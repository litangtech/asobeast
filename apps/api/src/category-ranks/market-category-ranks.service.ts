import { Injectable, NotFoundException } from '@nestjs/common';
import {
  chartGenreName,
  isChartGenre,
  OVERALL_GENRE,
  type CategoryCollection,
  type MarketCategoryCapture,
  type MarketCategoryRank,
  type MarketCategoryRanks,
  type Store,
} from '@asobeast/shared';
import { toDateKey } from '../analytics/analytics.support';
import { listingIn, NEWEST_FIRST } from '../apps/listing';
import { chartKeyOf } from '../charts/chart-key';
import type { MarketListingTarget } from '../jobs/daily-targets.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  isPaid,
  primaryGenreKey,
  primaryGenreName,
} from '../store-providers/raw-facts';
import type { CategoryBucket } from './category-ranks.service';

interface ListedApp {
  id: string;
  country: string;
  store: Store;
  unlistedMarkets: string[];
}

@Injectable()
export class MarketCategoryRanksService {
  constructor(private readonly prisma: PrismaService) {}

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
    const markets = await Promise.all(
      [app.country, ...Array.from(others).sort()].map((country) =>
        this.latestIn(app, country),
      ),
    );
    return { markets };
  }

  private async latestIn(
    app: ListedApp & { storeAppId: string },
    country: string,
  ): Promise<MarketCategoryRank> {
    const chart = await this.primaryChart(app, country);
    if (!chart) return { country, chart: null, capture: null };

    const [capture, grossing] = await Promise.all([
      this.latestCapture(app, country, chart.genre, chart.collection),
      this.latestCapture(app, country, chart.genre, 'grossing'),
    ]);
    return { country, chart, capture, grossing };
  }

  private async latestCapture(
    app: ListedApp & { storeAppId: string },
    country: string,
    genre: string,
    collection: CategoryCollection,
  ): Promise<MarketCategoryCapture | null> {
    const row = await this.prisma.chartCapture.findFirst({
      where: chartKeyOf({ store: app.store, country, collection, genre }),
      orderBy: { date: 'desc' },
      select: {
        date: true,
        depth: true,
        entries: {
          where: { storeAppId: app.storeAppId },
          take: 1,
          select: { position: true },
        },
        _count: { select: { entries: true } },
      },
    });
    return row
      ? {
          date: toDateKey(row.date),
          position: row.entries[0]?.position ?? null,
          depth: row.depth,
          listsNoApps: row._count.entries === 0,
        }
      : null;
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
    if (!snapshot) return null;
    const genre = primaryGenreKey(app.store, snapshot.raw);
    if (!genre || genre === OVERALL_GENRE || !isChartGenre(app.store, genre))
      return null;
    return {
      collection: isPaid(snapshot.raw) ? 'paid' : 'free',
      genre,
      genreName:
        chartGenreName(app.store, genre) ??
        primaryGenreName(app.store, snapshot.raw) ??
        genre,
    };
  }
}
