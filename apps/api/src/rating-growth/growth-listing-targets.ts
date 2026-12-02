import type { PrismaService } from '../prisma/prisma.service';
import type { MarketListingTarget } from '../jobs/daily-targets.service';

export async function growthListings(
  prisma: PrismaService,
  appId?: string,
): Promise<MarketListingTarget[]> {
  const [markets, rivals] = await Promise.all([
    prisma.ratingGrowthMarket.findMany({
      where: { appId, app: { delistedAt: null } },
      select: {
        country: true,
        app: { select: { id: true, country: true, store: true } },
      },
    }),
    prisma.ratingGrowthCompetitor.findMany({
      where: {
        appId,
        active: true,
        deletedAt: null,
        competitor: { delistedAt: null },
      },
      select: {
        country: true,
        competitor: { select: { id: true, country: true, store: true } },
      },
    }),
  ]);

  return [
    ...markets.map(({ country, app }) => ({ country, app })),
    ...rivals.map(({ country, competitor }) => ({ country, app: competitor })),
  ].flatMap(({ country, app }) =>
    app.country === country ? [] : [{ id: app.id, store: app.store, country }],
  );
}

export function mergeMarketListings(
  tracked: MarketListingTarget[],
  growth: MarketListingTarget[],
): MarketListingTarget[] {
  return [
    ...new Map(
      [...tracked, ...growth].map((target) => [
        `${target.id}~${target.country}`,
        target,
      ]),
    ).values(),
  ];
}
