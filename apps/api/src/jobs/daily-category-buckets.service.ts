import { Injectable } from '@nestjs/common';
import {
  CategoryBucket,
  CategoryRanksService,
} from '../category-ranks/category-ranks.service';
import { ChartFollowsService } from '../charts/chart-follows.service';
import { MarketCategoryRanksService } from '../category-ranks/market-category-ranks.service';
import {
  dedupeBuckets,
  type MarketListingTarget,
} from './daily-targets.service';

@Injectable()
export class DailyCategoryBuckets {
  constructor(
    private readonly categoryRanks: CategoryRanksService,
    private readonly chartFollows: ChartFollowsService,
    private readonly marketCategoryRanks: MarketCategoryRanksService,
  ) {}

  async forApps(
    appIds: string[],
    markets: readonly MarketListingTarget[],
  ): Promise<CategoryBucket[]> {
    const [home, regional] = await Promise.all([
      this.categoryRanks.buckets(appIds),
      this.marketCategoryRanks.buckets(markets),
    ]);
    return dedupeBuckets([...home, ...regional]);
  }

  async of(
    appIds: string[],
    markets: readonly MarketListingTarget[],
  ): Promise<CategoryBucket[]> {
    const [charted, followed] = await Promise.all([
      this.forApps(appIds, markets),
      this.chartFollows.buckets(),
    ]);
    return dedupeBuckets([...charted, ...followed]);
  }
}
