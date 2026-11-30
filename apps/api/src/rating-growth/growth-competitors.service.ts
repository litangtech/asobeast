import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { WorkspaceContext } from '../common/tenancy/workspace-context';
import { PrismaService } from '../prisma/prisma.service';
import {
  enrollGrowthMarket,
  GROWTH_APP,
  growthApp,
  lockGrowthApp,
} from './growth-market';

@Injectable()
export class GrowthCompetitorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspace: WorkspaceContext,
  ) {}

  async bind(
    appId: string,
    country: string,
    competitorId: string,
  ): Promise<void> {
    await growthApp(this.prisma, appId, country);
    const workspaceId = this.workspace.require('rating growth competitor');
    await this.prisma.withTransaction(async (tx) => {
      await lockGrowthApp(tx, appId);
      const competitor = await tx.app.findFirst({
        where: {
          id: competitorId,
          primaryAppId: appId,
          isCompetitor: true,
          store: 'APP_STORE',
        },
        select: GROWTH_APP,
      });
      if (!competitor)
        throw new NotFoundException(
          'Add this app to the competitor library first',
        );
      if (
        competitor.delistedAt ||
        competitor.unlistedMarkets.includes(country)
      ) {
        throw new BadRequestException(
          'This competitor is not listed in the selected market',
        );
      }
      const key = { appId, country, competitorId };
      const where = { appId_country_competitorId: key };
      const binding = await tx.ratingGrowthCompetitor.findUnique({ where });
      if (binding && !binding.deletedAt) return;
      await this.ensureRoom(tx, appId, country);
      await enrollGrowthMarket(tx, appId, country, workspaceId);
      await tx.ratingGrowthCompetitor.upsert({
        where,
        create: { ...key, workspaceId },
        update: { active: true, deletedAt: null },
      });
    });
  }

  async setState(
    appId: string,
    country: string,
    competitorId: string,
    active: boolean | null,
  ): Promise<void> {
    await growthApp(this.prisma, appId, country);
    await this.prisma.withTransaction(async (tx) => {
      await lockGrowthApp(tx, appId);
      const { count } = await tx.ratingGrowthCompetitor.updateMany({
        where: { appId, country, competitorId, deletedAt: null },
        data:
          active === null
            ? { active: false, deletedAt: new Date() }
            : { active },
      });
      if (!count)
        throw new NotFoundException('Rating growth competitor not found');
    });
  }

  private async ensureRoom(
    tx: Prisma.TransactionClient,
    appId: string,
    country: string,
  ): Promise<void> {
    if (
      (await tx.ratingGrowthCompetitor.count({
        where: { appId, country, deletedAt: null },
      })) >= 20
    ) {
      throw new BadRequestException(
        'Rating growth supports up to 20 competitors per market',
      );
    }
  }
}
