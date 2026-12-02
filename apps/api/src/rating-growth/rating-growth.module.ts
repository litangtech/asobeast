import { Module } from '@nestjs/common';
import { RankingsModule } from '../rankings/rankings.module';
import { GrowthCorrelationService } from './growth-correlation.service';
import { JobsModule } from '../jobs/jobs.module';
import { StoreConnectModule } from '../store-connect/store-connect.module';
import { GrowthCompetitorsService } from './growth-competitors.service';
import { CompetitorMarketsService } from '../competitors/competitor-markets';
import { GrowthEventsService } from './growth-events.service';
import { GrowthRefreshService } from './growth-refresh.service';
import { RatingGrowthController } from './rating-growth.controller';
import { RatingGrowthService } from './rating-growth.service';

@Module({
  imports: [JobsModule, StoreConnectModule, RankingsModule],
  controllers: [RatingGrowthController],
  providers: [
    GrowthCompetitorsService,
    CompetitorMarketsService,
    GrowthCorrelationService,
    GrowthEventsService,
    GrowthRefreshService,
    RatingGrowthService,
  ],
})
export class RatingGrowthModule {}
