import { addUtcDays, utcDayOf } from '@asobeast/shared';
import type {
  RatingGrowthApp,
  RatingGrowthEvent,
  RatingGrowthQuery,
  RatingGrowthRange,
  RatingGrowthReport,
  RatingGrowthWindow,
} from '@asobeast/shared';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { listingIn } from '../apps/listing';
import { PrismaService } from '../prisma/prisma.service';
import { SECRET_BOX } from '../store-connect/secret-box.provider';
import type { SecretBox } from '../common/crypto/secret-box';
import { GrowthEventsService } from './growth-events.service';
import { GROWTH_APP, growthApp, type GrowthAppRow } from './growth-market';
import {
  dailyRatings,
  endingOn,
  growthDate,
  growthSeries,
  latestCommonDay,
  measureGrowth,
  preceding,
  rangeLength,
  ratingNotes,
  rollingGrowth,
  type GrowthHistory,
  type RatingNote,
  type RatingObservation,
} from './growth-measurements';

type AppBinding = {
  app: GrowthAppRow;
  active: boolean;
  trackedSince: string | null;
};

type GrowthPeriod = {
  country: string;
  requested: RatingGrowthRange;
  effective: RatingGrowthRange;
  rollingThrough: string;
};

const appSummary = (app: GrowthAppRow) => ({
  id: app.id,
  name: app.name ?? app.storeAppId,
  iconUrl: app.iconUrl,
  storeAppId: app.storeAppId,
});

function latestDay(days: Iterable<string>): string | null {
  return [...days].sort().at(-1) ?? null;
}

function asDownloadCount(value: Prisma.JsonValue | undefined): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) ? count : null;
}

function getDownloadCount(
  data: Prisma.JsonValue,
  country: string,
): number | null {
  if (data === null || typeof data !== 'object' || Array.isArray(data))
    return null;
  return asDownloadCount(data[country]);
}

function boundaryNotes(events: RatingGrowthEvent[]): Map<string, RatingNote> {
  const notes = new Map<string, RatingNote>();
  for (const event of events) {
    if (event.type === 'ratingReset') notes.set(event.start, 'reset');
    if (event.type === 'ratingAnomaly' && !notes.has(event.start))
      notes.set(event.start, 'anomaly');
    if (event.type === 'ratingVerified' && notes.get(event.start) !== 'reset') {
      notes.set(event.start, 'verified');
    }
  }
  return notes;
}

function validatedRange(
  query: RatingGrowthQuery,
  today: string,
): RatingGrowthRange {
  const { from, to } = query;
  if (to < from || rangeLength({ from, to }) > 366) {
    throw new BadRequestException('Select a date range of up to 366 days');
  }
  if (to >= today)
    throw new BadRequestException(
      'Select complete days ending before today (UTC)',
    );
  return { from, to };
}

function measurementApp(
  binding: AppBinding,
  history: GrowthHistory,
  period: GrowthPeriod,
  own: boolean,
): RatingGrowthApp {
  const ratingAsOf = latestDay(history.ratings.keys());
  const downloadAsOf = latestDay(history.downloads.keys());
  return {
    ...appSummary(binding.app),
    isOwn: own,
    active: binding.active,
    trackedSince: binding.trackedSince,
    unavailable:
      Boolean(binding.app.delistedAt) ||
      binding.app.unlistedMarkets.includes(period.country),
    ratingAsOf,
    downloadAsOf,
    latestRatingCount: ratingAsOf
      ? (history.ratings.get(ratingAsOf)?.ratingCount ?? null)
      : null,
    current: measureGrowth(history, period.effective),
    previous: measureGrowth(history, preceding(period.effective)),
    rolling: rollingGrowth(history, period.rollingThrough),
    points: [],
  };
}

@Injectable()
export class RatingGrowthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: GrowthEventsService,
    @Inject(SECRET_BOX) private readonly box: SecretBox | null,
  ) {}

  async report(
    id: string,
    query: RatingGrowthQuery,
    now = new Date(),
  ): Promise<RatingGrowthReport> {
    const requestedRange = validatedRange(query, utcDayOf(now));
    const country = query.country;
    const app = await growthApp(this.prisma, id, country);
    const earliest = addUtcDays(preceding(requestedRange).from, -106);
    const lookback = { from: earliest, to: requestedRange.to };
    const { bindings, available, enrolled, connection, marked, latestRating } =
      await this.seriesInputs(app, country, lookback, now);
    const [observations, downloads] = await Promise.all([
      this.observations(
        [app, ...bindings.map((item) => item.app)],
        country,
        lookback,
      ),
      connection
        ? this.downloads(id, country, lookback)
        : new Map<string, number>(),
    ]);
    const own = dailyRatings(observations.get(id) ?? []);
    const ownHistory: GrowthHistory = {
      ratings: own,
      downloads,
      notes: ratingNotes(own, boundaryNotes(marked)),
      missingDownloads: connection ? 'missingDownloads' : 'notConnected',
    };
    const effective = this.effectiveRange(
      ownHistory,
      requestedRange,
      query.align,
    );
    const period: GrowthPeriod = {
      country,
      effective,
      requested: requestedRange,
      rollingThrough: latestCommonDay(ownHistory, effective.to) ?? effective.to,
    };
    const ownSeries = measurementApp(
      { app, active: true, trackedSince: null },
      ownHistory,
      period,
      true,
    );
    if (latestRating) {
      ownSeries.ratingAsOf = utcDayOf(latestRating.capturedAt);
      ownSeries.latestRatingCount = latestRating.ratingCount;
    }
    ownSeries.points = growthSeries(
      ownHistory,
      requestedRange,
      query.window ?? 30,
    );
    const competitors = this.competitorSeries(
      bindings,
      observations,
      query,
      period,
    );
    const bound = new Set(bindings.map(({ app }) => app.id));
    return {
      country,
      requestedRange,
      snapshots: 'appStore',
      downloads: connection ? 'appStoreConnect' : null,
      own: ownSeries,
      competitors,
      availableCompetitors: available
        .filter((candidate) => !bound.has(candidate.id))
        .map(appSummary),
      events: marked.filter(
        (event) => (event.end ?? event.start) >= requestedRange.from,
      ),
      enrolled: enrolled !== null,
    };
  }

  private async seriesInputs(
    app: GrowthAppRow,
    country: string,
    lookback: RatingGrowthRange,
    now: Date,
  ) {
    const id = app.id;
    const [bindings, available, enrolled, connection, marked, latestRating] =
      await Promise.all([
        this.bindings(id, country),
        this.prisma.app.findMany({
          where: { primaryAppId: id, isCompetitor: true, store: 'APP_STORE' },
          select: GROWTH_APP,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        }),
        this.prisma.ratingGrowthMarket.findUnique({
          where: { appId_country: { appId: id, country } },
        }),
        this.connected(),
        this.events.list(id, country, lookback),
        this.prisma.appSnapshot.findFirst({
          where: {
            appId: id,
            ...listingIn(app.country, country),
            capturedAt: { lte: now },
            ratingCount: { not: null },
            raw: { path: ['reviews'], not: Prisma.AnyNull },
          },
          orderBy: [{ capturedAt: 'desc' }, { id: 'desc' }],
          select: { ratingCount: true, capturedAt: true },
        }),
      ]);
    return { bindings, available, enrolled, connection, marked, latestRating };
  }

  async connected(): Promise<boolean> {
    if (!this.box) return false;
    return Boolean(
      await this.prisma.storeConnection.findFirst({
        where: { store: 'APP_STORE', status: 'active' },
        select: { id: true },
      }),
    );
  }

  private effectiveRange(
    history: GrowthHistory,
    requested: RatingGrowthRange,
    align?: boolean,
  ): RatingGrowthRange {
    if (!align) return requested;
    const latest = latestCommonDay(history, requested.to);
    if (!latest || latest < requested.from) return requested;
    return endingOn(latest, rangeLength(requested));
  }

  private async bindings(id: string, country: string): Promise<AppBinding[]> {
    const [rows, original] = await Promise.all([
      this.prisma.ratingGrowthCompetitor.findMany({
        where: { appId: id, country, deletedAt: null },
        select: {
          active: true,
          trackedSince: true,
          competitor: { select: GROWTH_APP },
        },
        orderBy: [{ trackedSince: 'asc' }, { competitorId: 'asc' }],
      }),
      this.prisma.app.findMany({
        where: {
          primaryAppId: id,
          isCompetitor: true,
          store: 'APP_STORE',
          country,
          ratingGrowthOf: { none: { appId: id } },
        },
        select: { ...GROWTH_APP, createdAt: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
    ]);
    return [
      ...rows.map(({ competitor, active, trackedSince }) => ({
        app: competitor,
        active,
        trackedSince: utcDayOf(trackedSince),
      })),
      ...original.map((app) => ({
        app,
        active: true,
        trackedSince: utcDayOf(app.createdAt),
      })),
    ];
  }

  private async observations(
    apps: GrowthAppRow[],
    country: string,
    range: RatingGrowthRange,
  ) {
    const rows = await this.prisma.appSnapshot.findMany({
      where: {
        OR: apps.map((app) => ({
          appId: app.id,
          ...listingIn(app.country, country),
        })),
        raw: { path: ['reviews'], not: Prisma.AnyNull },
        capturedAt: {
          gte: growthDate(range.from),
          lt: growthDate(addUtcDays(range.to, 1)),
        },
      },
      orderBy: [{ capturedAt: 'asc' }, { id: 'asc' }],
      select: {
        appId: true,
        capturedAt: true,
        ratingCount: true,
        ratingAvg: true,
      },
    });
    const byApp = new Map<string, RatingObservation[]>();
    for (const row of rows) {
      const collection = byApp.get(row.appId);
      if (collection) collection.push(row);
      else byApp.set(row.appId, [row]);
    }
    return byApp;
  }

  private async downloads(
    id: string,
    country: string,
    range: RatingGrowthRange,
  ): Promise<Map<string, number>> {
    const days = await this.prisma.storeDownloadDay.findMany({
      where: {
        appId: id,
        date: { gte: growthDate(range.from), lte: growthDate(range.to) },
      },
      select: { date: true, processingDate: true, countries: true },
    });
    const downloaded = new Map<string, number>();
    for (const row of days) {
      const day = utcDayOf(row.date);
      if (utcDayOf(row.processingDate) < addUtcDays(day, 2)) continue;
      const value = getDownloadCount(row.countries, country);
      if (value !== null) downloaded.set(day, value);
    }
    return downloaded;
  }

  private competitorSeries(
    bindings: AppBinding[],
    observations: ReadonlyMap<string, RatingObservation[]>,
    query: RatingGrowthQuery,
    period: GrowthPeriod,
  ): RatingGrowthApp[] {
    const histories = bindings.map((binding) => {
      const ratings = dailyRatings(observations.get(binding.app.id) ?? []);
      const history: GrowthHistory = {
        ratings,
        downloads: new Map(),
        notes: ratingNotes(ratings, new Map()),
        missingDownloads: 'noCompetitorDownloads',
      };
      return {
        history,
        app: measurementApp(binding, history, period, false),
      };
    });
    histories.sort(
      (a, b) =>
        (b.app.current.netRatings ?? -Infinity) -
        (a.app.current.netRatings ?? -Infinity),
    );
    const selected = new Set(
      query.competitorIds ??
        histories
          .filter(({ app }) => app.active)
          .slice(0, 3)
          .map(({ app }) => app.id),
    );
    const window: RatingGrowthWindow = query.window ?? 30;
    return histories.map(({ history, app }) => ({
      ...app,
      points: selected.has(app.id)
        ? growthSeries(history, period.requested, window)
        : [],
    }));
  }
}
