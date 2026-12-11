import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  chartGenreName,
  assertStorefront,
  isChartGenre,
  OVERALL_GENRE,
  type ChartKey,
  type CategoryRankSeries,
  type CategoryRankSeriesItem,
  type MarketCategoryCapture,
  type MarketCategoryRank,
  type MarketCategoryRanks,
  type Store,
} from '@asobeast/shared';
import { toDateKey } from '../analytics/analytics.support';
import {
  HOME_LISTING,
  listingIn,
  listingMarket,
  NEWEST_FIRST,
} from '../apps/listing';
import { chartKeyOf } from '../charts/chart-key';
import type { MarketListingTarget } from '../jobs/daily-targets.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  isPaid,
  primaryGenreKey,
  primaryGenreName,
} from '../store-providers/raw-facts';
import type { CategoryBucket } from './category-ranks.service';
import { categoryHistoryRange } from './category-history-range';
import type { CategoryRankHistoryQueryDto } from './dto/category-rank-history-query.dto';

interface ListedApp {
  id: string;
  country: string;
  store: Store;
  unlistedMarkets: string[];
}

type MarketChart = NonNullable<MarketCategoryRank['chart']>;

const captureKey = ({
  country,
  collection,
  genre,
}: {
  country: string;
  collection: string;
  genre: string;
}) => `${country}:${collection}:${genre}`;

function chartOf(store: Store, raw: Prisma.JsonValue): MarketChart | null {
  const genre = primaryGenreKey(store, raw);
  if (!genre || genre === OVERALL_GENRE || !isChartGenre(store, genre)) {
    return null;
  }
  return {
    collection: isPaid(raw) ? 'paid' : 'free',
    genre,
    genreName:
      chartGenreName(store, genre) ?? primaryGenreName(store, raw) ?? genre,
  };
}

@Injectable()
export class MarketCategoryRanksService {
  constructor(private readonly prisma: PrismaService) {}

  async history(
    appId: string,
    query: CategoryRankHistoryQueryDto,
    home: () => Promise<CategoryRankSeries>,
  ): Promise<CategoryRankSeries> {
    const country = query.country;
    if (!country) return home();
    const app = await this.prisma.app.findFirst({
      where: { id: appId },
      select: {
        id: true,
        store: true,
        storeAppId: true,
        country: true,
        unlistedMarkets: true,
      },
    });
    if (!app) throw new NotFoundException(`App ${appId} not found`);
    assertStorefront(app.store, country);
    if (country === app.country) return home();

    const chart = await this.primaryChart(app, country);
    if (!chart) return { series: [] };
    const keys = ([chart.collection, 'grossing'] as const).map((collection) =>
      chartKeyOf({ store: app.store, country, genre: chart.genre, collection }),
    );
    const rows = await this.prisma.chartCapture.findMany({
      where: {
        OR: keys,
        date: categoryHistoryRange(query),
        entries: { some: {} },
      },
      orderBy: { date: 'asc' },
      select: {
        collection: true,
        date: true,
        depth: true,
        entries: {
          where: { storeAppId: app.storeAppId },
          orderBy: { position: 'asc' },
          take: 1,
          select: { position: true },
        },
      },
    });
    const series: CategoryRankSeriesItem[] = keys.flatMap(
      ({ collection, genre }) => {
        const points = rows
          .filter((row) => row.collection === collection)
          .map((row) => ({
            date: toDateKey(row.date),
            position: row.entries[0]?.position ?? null,
            depth: row.depth,
          }));
        const last = points.at(-1);
        return last
          ? [
              {
                collection,
                genre,
                genreName: chart.genreName,
                points,
                current: last.position,
                depth: last.depth,
              },
            ]
          : [];
      },
    );
    return { series };
  }

  async buckets(
    targets: readonly MarketListingTarget[],
  ): Promise<CategoryBucket[]> {
    if (targets.length === 0) return [];
    const ids = [...new Set(targets.map(({ id }) => id))];
    const apps = await this.prisma.app.findMany({
      where: { id: { in: ids }, isCompetitor: false, delistedAt: null },
      select: { id: true, country: true, store: true, unlistedMarkets: true },
    });
    const byId = new Map(apps.map((app) => [app.id, app]));
    const buckets = await Promise.all(
      targets.map(async ({ id, country }) => {
        const app = byId.get(id);
        if (!app || country === app.country) return null;
        const chart = await this.primaryChart(app, country);
        if (!chart) return null;
        const base = { country, store: app.store, genre: chart.genre };
        return [
          { ...base, collection: chart.collection },
          { ...base, collection: 'grossing' as const },
        ];
      }),
    );
    return buckets.flatMap((bucket) => bucket ?? []);
  }

  async latest(appId: string): Promise<MarketCategoryRanks> {
    const app = await this.prisma.app.findFirst({
      where: { id: appId },
      select: {
        id: true,
        storeAppId: true,
        country: true,
        store: true,
        unlistedMarkets: true,
        tracked: {
          where: { active: true },
          select: { keyword: { select: { country: true } } },
        },
        ratingGrowthMarkets: { select: { country: true } },
      },
    });
    if (!app) throw new NotFoundException(`App ${appId} not found`);
    const others = new Set([
      ...app.tracked.map(({ keyword }) => keyword.country),
      ...app.ratingGrowthMarkets.map(({ country }) => country),
    ]);
    others.delete(app.country);
    const countries = [app.country, ...Array.from(others).sort()];
    const charts = await this.listedCharts(app, countries);
    const keys = countries.flatMap((country) => {
      const chart = charts.get(country);
      if (!chart) return [];
      const base = { store: app.store, country, genre: chart.genre };
      return [
        chartKeyOf({ ...base, collection: chart.collection }),
        chartKeyOf({ ...base, collection: 'grossing' }),
      ];
    });
    const captures = await this.latestCaptures(keys, app.storeAppId);
    return {
      markets: countries.map((country) => {
        const chart = charts.get(country);
        if (!chart) return { country, chart: null, capture: null };
        const base = { country, genre: chart.genre };
        return {
          country,
          chart,
          capture:
            captures.get(
              captureKey({ ...base, collection: chart.collection }),
            ) ?? null,
          grossing:
            captures.get(captureKey({ ...base, collection: 'grossing' })) ??
            null,
        };
      }),
    };
  }

  private async listedCharts(
    app: ListedApp,
    countries: readonly string[],
  ): Promise<Map<string, MarketChart>> {
    const listed = countries.filter(
      (country) => !app.unlistedMarkets.includes(country),
    );
    if (listed.length === 0) return new Map();
    const newest = await this.prisma.appSnapshot.groupBy({
      by: ['country'],
      where: {
        appId: app.id,
        OR: listed.map((country) => listingIn(app.country, country)),
      },
      _max: { capturedAt: true },
    });
    if (newest.length === 0) return new Map();
    const snapshots = await this.prisma.appSnapshot.findMany({
      where: {
        appId: app.id,
        localization: HOME_LISTING.localization,
        OR: newest.flatMap(({ country, _max }) =>
          _max.capturedAt ? [{ country, capturedAt: _max.capturedAt }] : [],
        ),
      },
      orderBy: { id: 'desc' },
      select: { country: true, raw: true },
    });
    const charts = new Map<string, MarketChart>();
    const seen = new Set<string>();
    for (const { country, raw } of snapshots) {
      const market = listingMarket(app.country, country);
      if (seen.has(market)) continue;
      seen.add(market);
      const chart = chartOf(app.store, raw);
      if (chart) charts.set(market, chart);
    }
    return charts;
  }

  private async latestCaptures(
    keys: ChartKey[],
    storeAppId: string,
  ): Promise<Map<string, MarketCategoryCapture>> {
    if (keys.length === 0) return new Map();
    const newest = await this.prisma.chartCapture.groupBy({
      by: ['store', 'country', 'genre', 'collection', 'device'],
      where: { OR: keys },
      _max: { date: true },
    });
    if (newest.length === 0) return new Map();
    const rows = await this.prisma.chartCapture.findMany({
      where: {
        OR: newest.flatMap(({ _max, ...key }) =>
          _max.date ? [{ ...key, date: _max.date }] : [],
        ),
      },
      select: {
        store: true,
        country: true,
        genre: true,
        collection: true,
        device: true,
        date: true,
        depth: true,
        entries: {
          where: { storeAppId },
          orderBy: { position: 'asc' },
          take: 1,
          select: { position: true },
        },
        _count: { select: { entries: true } },
      },
    });
    return new Map(
      rows.map((row) => [
        captureKey(row),
        {
          date: toDateKey(row.date),
          position: row.entries[0]?.position ?? null,
          depth: row.depth,
          listsNoApps: row._count.entries === 0,
        },
      ]),
    );
  }

  private async primaryChart(
    app: ListedApp,
    country: string,
  ): Promise<MarketCategoryRank['chart']> {
    if (app.unlistedMarkets.includes(country)) return null;
    const snapshot = await this.prisma.appSnapshot.findFirst({
      where: { appId: app.id, ...listingIn(app.country, country) },
      orderBy: NEWEST_FIRST,
      select: { raw: true },
    });
    return snapshot ? chartOf(app.store, snapshot.raw) : null;
  }
}
