import { Injectable } from '@nestjs/common';
import type { RatingGrowthRefresh } from '@asobeast/shared';
import { OnDemandLimiter } from '../auth/on-demand.limiter';
import { WorkspaceContext } from '../common/tenancy/workspace-context';
import { PipelineService } from '../jobs/pipeline.service';
import { PrismaService } from '../prisma/prisma.service';
import { StoreReportQueue } from '../store-connect/store-report-queue';
import { enrollGrowthMarket, growthApp, lockGrowthApp } from './growth-market';
import { RatingGrowthService } from './rating-growth.service';

@Injectable()
export class GrowthRefreshService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspace: WorkspaceContext,
    private readonly pipeline: PipelineService,
    private readonly reports: StoreReportQueue,
    private readonly growth: RatingGrowthService,
    private readonly limiter: OnDemandLimiter,
  ) {}

  async refresh(id: string, country: string): Promise<RatingGrowthRefresh> {
    await growthApp(this.prisma, id, country);
    const workspaceId = this.workspace.require('rating growth refresh');
    await this.limiter.consume('runDaily');
    await this.prisma.withTransaction(async (tx) => {
      await lockGrowthApp(tx, id);
      await enrollGrowthMarket(tx, id, country, workspaceId);
    });
    const summary = await this.pipeline.fanOutApp(id);
    const reports = (await this.growth.connected())
      ? (await this.reports.enqueue(workspaceId, 'APP_STORE')).outcome
      : 'unavailable';
    return { listings: summary.apps, reports };
  }
}
