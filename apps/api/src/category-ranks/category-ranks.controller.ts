import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CategoryRankSeries, MarketCategoryRanks } from '@asobeast/shared';
import { CategoryRankHistoryQueryDto } from './dto/category-rank-history-query.dto';
import { MarketCategoryRanksService } from './market-category-ranks.service';
import { CategoryRanksService } from './category-ranks.service';

@ApiTags('category-ranks')
@Controller('apps')
export class CategoryRanksController {
  constructor(
    private readonly categoryRanks: CategoryRanksService,
    private readonly marketCategoryRanks: MarketCategoryRanksService,
  ) {}

  @Get(':id/category-ranks/markets')
  @ApiOperation({
    summary:
      'Latest position in the primary category of each tracked storefront',
  })
  markets(@Param('id') id: string): Promise<MarketCategoryRanks> {
    return this.marketCategoryRanks.latest(id);
  }

  @Get(':id/category-ranks')
  @ApiOperation({ summary: 'Category rank history series for an app' })
  history(
    @Param('id') id: string,
    @Query() query: CategoryRankHistoryQueryDto,
  ): Promise<CategoryRankSeries> {
    return this.marketCategoryRanks.history(id, query, () =>
      this.categoryRanks.history(id, query),
    );
  }
}
