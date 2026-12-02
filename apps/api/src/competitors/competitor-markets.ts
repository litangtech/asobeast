import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { assertStorefront } from '@asobeast/shared';
import type { Prisma, Store } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  enrollGrowthMarket,
  lockGrowthApp,
} from '../rating-growth/growth-market';

export function competitorMarkets(
  home: string,
  assignments: readonly { country: string; deletedAt: Date | null }[],
): string[] {
  return assignments.length
    ? assignments
        .filter(({ deletedAt }) => !deletedAt)
        .map(({ country }) => country)
    : [home];
}

export function competitorInMarket(country: string): Prisma.AppWhereInput {
  return {
    OR: [
      { ratingGrowthOf: { some: { country, deletedAt: null } } },
      { country, ratingGrowthOf: { none: {} } },
    ],
  };
}

type Competitor = {
  id: string;
  country: string;
  store: Store;
  workspaceId: string;
  createdAt: Date;
  delistedAt: Date | null;
  unlistedMarkets: string[];
};

@Injectable()
export class CompetitorMarketsService {
  constructor(private readonly prisma: PrismaService) {}

  async bind(
    appId: string,
    country: string,
    competitorId: string,
  ): Promise<void> {
    await this.prisma.withTransaction(async (tx) => {
      const item = await this.find(tx, appId, competitorId);
      await this.assign(tx, appId, country, item);
    });
  }

  async assign(
    tx: Prisma.TransactionClient,
    appId: string,
    country: string,
    competitor: Competitor,
  ): Promise<void> {
    assertStorefront(competitor.store, country);
    if (competitor.delistedAt || competitor.unlistedMarkets.includes(country)) {
      throw new BadRequestException(
        'This competitor is not listed in the selected market',
      );
    }
    await lockGrowthApp(tx, appId);
    if (competitor.country !== country) {
      await this.recordOriginalMarket(tx, appId, competitor);
    }
    const key = { appId, country, competitorId: competitor.id };
    const where = { appId_country_competitorId: key };
    const binding = await tx.ratingGrowthCompetitor.findUnique({ where });
    if (binding && !binding.deletedAt) return;
    if (competitor.store === 'APP_STORE') {
      if (
        (await tx.ratingGrowthCompetitor.count({
          where: { appId, country, deletedAt: null },
        })) >= 20
      ) {
        throw new BadRequestException(
          'Rating growth supports up to 20 competitors per market',
        );
      }
      await enrollGrowthMarket(tx, appId, country, competitor.workspaceId);
    }
    await tx.ratingGrowthCompetitor.upsert({
      where,
      create: { ...key, workspaceId: competitor.workspaceId },
      update: { active: true, deletedAt: null },
    });
  }

  async setState(
    appId: string,
    country: string,
    competitorId: string,
    active: boolean | null,
  ): Promise<void> {
    await this.prisma.withTransaction(async (tx) => {
      const competitor = await this.find(tx, appId, competitorId);
      assertStorefront(competitor.store, country);
      await lockGrowthApp(tx, appId);
      await this.recordOriginalMarket(tx, appId, competitor);
      const { count } = await tx.ratingGrowthCompetitor.updateMany({
        where: { appId, country, competitorId, deletedAt: null },
        data:
          active === null
            ? { active: false, deletedAt: new Date() }
            : { active },
      });
      if (!count)
        throw new NotFoundException('Competitor is not tracked in this market');
    });
  }

  private async find(
    tx: Prisma.TransactionClient,
    appId: string,
    competitorId: string,
  ) {
    const competitor = await tx.app.findFirst({
      where: { id: competitorId, primaryAppId: appId, isCompetitor: true },
      select: {
        id: true,
        country: true,
        store: true,
        workspaceId: true,
        createdAt: true,
        delistedAt: true,
        unlistedMarkets: true,
      },
    });
    if (!competitor)
      throw new NotFoundException(
        'Add this app to the competitor library first',
      );
    return competitor;
  }

  private async recordOriginalMarket(
    tx: Prisma.TransactionClient,
    appId: string,
    competitor: Competitor,
  ): Promise<void> {
    if (
      await tx.ratingGrowthCompetitor.findFirst({
        where: { appId, competitorId: competitor.id },
        select: { country: true },
      })
    )
      return;
    await tx.ratingGrowthCompetitor.create({
      data: {
        appId,
        competitorId: competitor.id,
        country: competitor.country,
        workspaceId: competitor.workspaceId,
        trackedSince: competitor.createdAt,
      },
    });
  }
}
