import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  addUtcDays,
  assertStorefront,
  CompetitorAnalysis,
  CompetitorDiscovery,
  CompetitorItem,
  CompetitorMetadataRow,
  countChars,
  isStorefront,
  KeywordComparison,
  parseStoreUrl,
  PositionMapPoint,
  THREAT_WINDOW_DAYS,
  TrackedKeywordItem,
  utcDayOf,
  visibility,
} from '@asobeast/shared';
import { QuotaService } from '../auth/quota.service';
import { AppCaptureService } from '../apps/app-capture.service';
import { toCompetitorItem } from '../apps/apps.mapper';
import { KeywordsService } from '../keywords/keywords.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  competitorGapLists,
  GapRow,
  GapScope,
  threatReadScope,
} from './competitor-gap-lists';
import { existingGapLists } from './competitor-gaps';
import { recentChecks } from './competitor-recent-checks';
import { aggregateDiscovery } from './discovery';
import {
  DiscoveryQueryDto,
  MAX_DISCOVERY_DAYS,
} from './dto/discovery-query.dto';
import {
  LATEST_HOME_LISTING,
  latestListingForAppMarket,
} from '../apps/listing';
import { TOP_TEN_ROWS } from '../rankings/top-ten';
import { StoreAppNotFoundError } from '../store-providers/errors';
import {
  competitorMarkets,
  CompetitorMarketsService,
} from './competitor-markets';

const DAY_MS = 24 * 60 * 60 * 1000;

function utcToday(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

function discoverySince(days: number): Date {
  return new Date(utcToday().getTime() - days * DAY_MS);
}

interface AppRow {
  id: string;
  name: string | null;
  delistedAt: Date | null;
  snapshots: {
    title: string;
    subtitle: string | null;
    ratingAvg: number | null;
  }[];
}

const gapScope = (primaryId: string, competitors: AppRow[]): GapScope => ({
  primaryId,
  competitors: competitors.map((competitor) => ({
    id: competitor.id,
    delisted: competitor.delistedAt !== null,
  })),
});

const gapRows = (
  comparison: KeywordComparison,
  tracked: ReadonlyMap<string, TrackedKeywordItem>,
): GapRow[] =>
  comparison.rows.map((row) => ({ row, item: tracked.get(row.keywordId) }));

@Injectable()
export class CompetitorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly keywords: KeywordsService,
    private readonly capture: AppCaptureService,
    private readonly quota: QuotaService,
    private readonly markets: CompetitorMarketsService,
  ) {}

  async add(
    primaryId: string,
    url: string,
    spend?: () => Promise<void>,
    country?: string,
  ): Promise<CompetitorItem> {
    const primary = await this.prisma.app.findFirst({
      where: { id: primaryId, isCompetitor: false },
      select: { id: true, store: true, storeAppId: true, country: true },
    });

    if (!primary) {
      throw new NotFoundException(`App ${primaryId} not found`);
    }

    const { store, storeAppId } = parseStoreUrl(url);
    if (store !== primary.store) {
      throw new BadRequestException(
        'Competitor must be on the same store as the primary app',
      );
    }
    if (storeAppId === primary.storeAppId) {
      throw new ConflictException(
        `${storeAppId} is the app you are adding competitors to. An app cannot be its own competitor.`,
      );
    }
    if (country) assertStorefront(store, country);
    const known = await this.prisma.app.findFirst({
      where: { primaryAppId: primary.id, storeAppId, isCompetitor: true },
      include: { snapshots: LATEST_HOME_LISTING },
    });
    if (known) {
      if (country) await this.markets.bind(primary.id, country, known.id);
      return toCompetitorItem(known, known.snapshots[0] ?? null);
    }
    await this.quota.assertRoom('competitors', primary.id);
    await spend?.();

    const captureIn = (market: string) =>
      this.capture.capture(store, storeAppId, market, {
        primaryAppId: primary.id,
        admit: this.quota.admitCompetitor(primary.id),
        onCaptured: country
          ? (tx, app) => this.markets.assign(tx, primary.id, country, app)
          : undefined,
      });
    const { app, snapshot } = await captureIn(country ?? primary.country).catch(
      async (error: unknown) => {
        if (country || !(error instanceof StoreAppNotFoundError)) throw error;
        const seen = await this.prisma.serpEntry.findFirst({
          where: {
            storeAppId,
            date: { gte: discoverySince(MAX_DISCOVERY_DAYS) },
            ...TOP_TEN_ROWS,
            keyword: {
              store,
              country: { not: primary.country },
              tracked: { some: { appId: primary.id, active: true } },
            },
          },
          orderBy: [{ date: 'desc' }, { keyword: { country: 'asc' } }],
          select: { keyword: { select: { country: true } } },
        });
        const fallback = seen?.keyword.country;
        if (!fallback || !isStorefront(store, fallback)) throw error;
        return captureIn(fallback);
      },
    );

    return toCompetitorItem(app, snapshot);
  }

  async list(primaryId: string, country?: string): Promise<CompetitorItem[]> {
    const app = await this.ensureApp(primaryId);
    if (country) assertStorefront(app.store, country);
    const competitors = await this.prisma.app.findMany({
      where: { primaryAppId: primaryId },
      include: {
        snapshots: country
          ? latestListingForAppMarket(country)
          : LATEST_HOME_LISTING,
        ratingGrowthOf: {
          where: { appId: primaryId },
          select: { country: true, deletedAt: true },
          orderBy: { country: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return competitors.map((competitor) => ({
      ...toCompetitorItem(competitor, competitor.snapshots[0] ?? null),
      markets: competitorMarkets(competitor.country, competitor.ratingGrowthOf),
    }));
  }

  async remove(primaryId: string, competitorId: string): Promise<void> {
    const competitor = await this.prisma.app.findFirst({
      where: {
        id: competitorId,
        primaryAppId: primaryId,
      },
      select: { id: true },
    });
    if (!competitor) {
      throw new NotFoundException(`Competitor ${competitorId} not found`);
    }
    await this.prisma.app.delete({ where: { id: competitor.id } });
  }

  async analysis(appId: string): Promise<CompetitorAnalysis> {
    await this.ensureApp(appId);
    const [comparison, tracked, primary, competitors] = await Promise.all([
      this.keywords.compare(appId, false),
      this.keywords.listTracked(appId),
      this.appRow({ id: appId }),
      this.prisma.app.findMany({
        where: { primaryAppId: appId },
        orderBy: { createdAt: 'asc' },
        select: this.appSelect(),
      }),
    ]);
    if (!primary) {
      throw new NotFoundException(`App ${appId} not found`);
    }

    const trackedById = new Map(tracked.map((item) => [item.keywordId, item]));
    const unassigned = new Set(
      comparison.competitors
        .filter(({ markets }) => markets?.length === 0)
        .map(({ id }) => id),
    );
    const scope = gapScope(
      appId,
      competitors.filter(({ id }) => !unassigned.has(id)),
    );
    const rows = gapRows(comparison, trackedById);
    const today = utcDayOf(new Date());
    const read = threatReadScope(rows, scope);
    const recent = await recentChecks(
      this.prisma,
      read.appIds,
      read.keywordIds,
      addUtcDays(today, -(THREAT_WINDOW_DAYS + 1)),
    );

    return {
      metadataComparison: [
        this.metadataRow(primary, true),
        ...competitors.map((competitor) => this.metadataRow(competitor, false)),
      ],
      gaps: {
        ...existingGapLists(comparison, trackedById),
        ...competitorGapLists({ scope, rows, recent, today }),
      },
      positionMap: this.positionMap(primary, competitors, comparison),
    };
  }

  async discovery(
    appId: string,
    query: Pick<DiscoveryQueryDto, 'days'>,
  ): Promise<CompetitorDiscovery> {
    const app = await this.prisma.app.findFirst({
      where: { id: appId },
      select: {
        storeAppId: true,
        country: true,
        competitors: { select: { storeAppId: true } },
        tracked: { where: { active: true }, select: { keywordId: true } },
      },
    });
    if (!app) {
      throw new NotFoundException(`App ${appId} not found`);
    }

    const known = [
      app.storeAppId,
      ...app.competitors.map((competitor) => competitor.storeAppId),
    ];
    const since = discoverySince(query.days);

    const rows = await this.prisma.serpEntry.findMany({
      where: {
        keywordId: { in: app.tracked.map((item) => item.keywordId) },
        date: { gte: since },
        storeAppId: { notIn: known },
        ...TOP_TEN_ROWS,
      },
      select: {
        storeAppId: true,
        title: true,
        developer: true,
        iconUrl: true,
        ratingAvg: true,
        ratingCount: true,
        position: true,
        date: true,
        keyword: { select: { text: true, country: true } },
      },
    });

    return {
      windowDays: query.days,
      items: aggregateDiscovery(
        rows.map((row) => ({
          storeAppId: row.storeAppId,
          title: row.title,
          developer: row.developer,
          iconUrl: row.iconUrl,
          ratingAvg: row.ratingAvg,
          ratingCount: row.ratingCount,
          position: row.position,
          date: row.date,
          country: row.keyword.country,
          keywordText: row.keyword.text,
        })),
        app.country,
      ),
    };
  }

  private positionMap(
    primary: AppRow,
    competitors: AppRow[],
    comparison: KeywordComparison,
  ): PositionMapPoint[] {
    const point = (app: AppRow, isYou: boolean): PositionMapPoint => ({
      appId: app.id,
      name: app.name,
      isYou,
      ratingAvg: app.snapshots[0]?.ratingAvg ?? null,
      visibility: visibility(
        comparison.rows.map((row) => ({
          traffic: row.traffic,
          position: isYou ? row.you : (row.positions[app.id] ?? null),
        })),
      ),
    });
    return [
      point(primary, true),
      ...competitors.map((competitor) => point(competitor, false)),
    ];
  }

  private metadataRow(app: AppRow, isYou: boolean): CompetitorMetadataRow {
    const snapshot = app.snapshots[0] ?? null;
    return {
      appId: app.id,
      name: app.name,
      isYou,
      title: snapshot?.title ?? null,
      titleChars: countChars(snapshot?.title ?? ''),
      subtitle: snapshot?.subtitle ?? null,
      subtitleChars: countChars(snapshot?.subtitle ?? ''),
    };
  }

  private appSelect() {
    return {
      id: true,
      name: true,
      delistedAt: true,
      snapshots: {
        ...LATEST_HOME_LISTING,
        select: { title: true, subtitle: true, ratingAvg: true },
      },
    };
  }

  private async appRow(where: { id: string }): Promise<AppRow | null> {
    return this.prisma.app.findFirst({
      where,
      select: this.appSelect(),
    });
  }

  private async ensureApp(appId: string) {
    const app = await this.prisma.app.findFirst({
      where: { id: appId },
      select: { store: true },
    });
    if (!app) {
      throw new NotFoundException(`App ${appId} not found`);
    }
    return app;
  }
}
