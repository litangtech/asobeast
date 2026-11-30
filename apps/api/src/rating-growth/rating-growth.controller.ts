import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  RatingGrowthEvent,
  RatingGrowthCorrelation,
  RatingGrowthRefresh,
  RatingGrowthReport,
} from '@asobeast/shared';
import type { User } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { SessionOnly } from '../auth/decorators/session-only.decorator';
import { SpendsStoreCapacity } from '../auth/decorators/spends-store-capacity.decorator';
import { OwnerGuard } from '../auth/guards/owner.guard';
import { QueuesWork } from '../redis/queues-work.decorator';
import { GrowthCorrelationService } from './growth-correlation.service';
import { GrowthCompetitorsService } from './growth-competitors.service';
import { GrowthEventsService } from './growth-events.service';
import { GrowthRefreshService } from './growth-refresh.service';
import {
  GrowthCompetitorStateDto,
  GrowthCorrelationDto,
  GrowthEventDto,
  GrowthMarketDto,
  GrowthReportDto,
} from './rating-growth.dto';
import { RatingGrowthService } from './rating-growth.service';

@ApiTags('rating-growth')
@Controller('apps/:id/rating-growth')
export class RatingGrowthController {
  constructor(
    private readonly growth: RatingGrowthService,
    private readonly events: GrowthEventsService,
    private readonly competitors: GrowthCompetitorsService,
    private readonly collector: GrowthRefreshService,
    private readonly correlation: GrowthCorrelationService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Read rating growth, download history and market comparisons',
  })
  report(
    @Param('id') id: string,
    @Query() query: GrowthReportDto,
  ): Promise<RatingGrowthReport> {
    return this.growth.report(id, query);
  }

  @Get('correlation')
  @ApiOperation({
    summary: 'Compare net new ratings with keyword rank movements',
  })
  readCorrelation(
    @Param('id') id: string,
    @Query() query: GrowthCorrelationDto,
  ): Promise<RatingGrowthCorrelation> {
    return this.correlation.read(id, query);
  }

  @Post('competitors/:competitorId')
  @HttpCode(204)
  @SessionOnly()
  @UseGuards(OwnerGuard)
  @ApiOperation({
    summary:
      'Track a competitor from the App’s competitor library in this market',
  })
  track(
    @Param('id') id: string,
    @Param('competitorId') competitorId: string,
    @Query() market: GrowthMarketDto,
  ): Promise<void> {
    return this.competitors.bind(id, market.country, competitorId);
  }

  @Patch('competitors/:competitorId')
  @HttpCode(204)
  @SessionOnly()
  @UseGuards(OwnerGuard)
  @ApiOperation({
    summary: 'Pause or resume rating growth tracking for a competitor',
  })
  setState(
    @Param('id') id: string,
    @Param('competitorId') competitorId: string,
    @Query() market: GrowthMarketDto,
    @Body() dto: GrowthCompetitorStateDto,
  ): Promise<void> {
    return this.competitors.setState(
      id,
      market.country,
      competitorId,
      dto.active,
    );
  }

  @Delete('competitors/:competitorId')
  @HttpCode(204)
  @SessionOnly()
  @UseGuards(OwnerGuard)
  @ApiOperation({
    summary: 'Stop comparing rating growth with a competitor in this market',
  })
  untrack(
    @Param('id') id: string,
    @Param('competitorId') competitorId: string,
    @Query() market: GrowthMarketDto,
  ): Promise<void> {
    return this.competitors.setState(id, market.country, competitorId, null);
  }

  @Post('events')
  @SessionOnly()
  @UseGuards(OwnerGuard)
  @ApiOperation({ summary: 'Record a rating growth event' })
  addEvent(
    @Param('id') id: string,
    @CurrentUser() actor: User,
    @Body() dto: GrowthEventDto,
  ): Promise<RatingGrowthEvent> {
    return this.events.save(id, actor.id, dto);
  }

  @Patch('events/:eventId')
  @SessionOnly()
  @UseGuards(OwnerGuard)
  @ApiOperation({ summary: 'Update a rating growth event' })
  editEvent(
    @Param('id') id: string,
    @Param('eventId') eventId: string,
    @CurrentUser() actor: User,
    @Body() dto: GrowthEventDto,
  ): Promise<RatingGrowthEvent> {
    return this.events.save(id, actor.id, dto, eventId);
  }

  @Delete('events/:eventId')
  @HttpCode(204)
  @SessionOnly()
  @UseGuards(OwnerGuard)
  @ApiOperation({ summary: 'Archive a rating growth event' })
  removeEvent(
    @Param('id') id: string,
    @Param('eventId') eventId: string,
    @CurrentUser() actor: User,
  ): Promise<void> {
    return this.events.remove(id, eventId, actor.id);
  }

  @Post('refresh')
  @HttpCode(202)
  @QueuesWork()
  @SpendsStoreCapacity()
  @SessionOnly()
  @UseGuards(OwnerGuard)
  @ApiOperation({
    summary: 'Queue rating and download collection for an App Store market',
  })
  refresh(
    @Param('id') id: string,
    @Body() market: GrowthMarketDto,
  ): Promise<RatingGrowthRefresh> {
    return this.collector.refresh(id, market.country);
  }
}
