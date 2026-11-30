import { Injectable, NotFoundException } from '@nestjs/common';
import { addUtcDays, type RatingGrowthCorrelation } from '@asobeast/shared';
import { RankingsService } from '../rankings/rankings.service';
import { growthCorrelation } from './growth-correlation';
import type { GrowthCorrelationDto } from './rating-growth.dto';
import { RatingGrowthService } from './rating-growth.service';

@Injectable()
export class GrowthCorrelationService {
  constructor(
    private readonly growth: RatingGrowthService,
    private readonly rankings: RankingsService,
  ) {}

  async read(
    id: string,
    input: GrowthCorrelationDto,
  ): Promise<RatingGrowthCorrelation> {
    const { from, to, lag, keywordId, country } = input;
    const report = await this.growth.report(id, {
      country,
      from,
      to,
      competitorIds: [],
    });
    const ranks = await this.rankings.history(id, {
      from: addUtcDays(from, -1),
      to,
      keywordIds: keywordId,
    });
    const keyword = ranks.series.find(
      (row) => row.country === country && row.keywordId === keywordId,
    );
    if (!keyword)
      throw new NotFoundException('Keyword not tracked in the selected market');
    return growthCorrelation(
      report.own.points,
      keyword.points,
      { from, to },
      lag,
    );
  }
}
