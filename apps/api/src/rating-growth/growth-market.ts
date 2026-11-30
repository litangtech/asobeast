import { NotFoundException } from '@nestjs/common';
import { assertStorefront } from '@asobeast/shared';
import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

export const GROWTH_APP = {
  id: true,
  country: true,
  storeAppId: true,
  name: true,
  iconUrl: true,
  delistedAt: true,
  unlistedMarkets: true,
} satisfies Prisma.AppSelect;

export type GrowthAppRow = Prisma.AppGetPayload<{ select: typeof GROWTH_APP }>;

export async function growthApp(
  prisma: PrismaService,
  id: string,
  country?: string,
) {
  const app = await prisma.app.findFirst({
    where: { id, store: 'APP_STORE', isCompetitor: false },
    select: GROWTH_APP,
  });
  if (!app)
    throw new NotFoundException(
      'Rating growth is available for tracked App Store apps',
    );
  if (country) assertStorefront('APP_STORE', country);
  return app;
}

export function lockGrowthApp(tx: Prisma.TransactionClient, appId: string) {
  return tx.$executeRaw`SELECT pg_advisory_xact_lock(9105368, hashtext(${appId}))`;
}

export async function enrollGrowthMarket(
  tx: Prisma.TransactionClient,
  appId: string,
  country: string,
  workspaceId: string,
): Promise<void> {
  const where = { appId_country: { appId, country } };
  if (
    await tx.ratingGrowthMarket.findUnique({ where, select: { country: true } })
  )
    return;
  await tx.ratingGrowthMarket.create({ data: { appId, country, workspaceId } });
}
