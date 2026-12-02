import { Injectable } from '@nestjs/common';
import { CompetitorMarketsService } from '../competitors/competitor-markets';
import { PrismaService } from '../prisma/prisma.service';
import { growthApp } from './growth-market';

@Injectable()
export class GrowthCompetitorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly markets: CompetitorMarketsService,
  ) {}

  async bind(
    appId: string,
    country: string,
    competitorId: string,
  ): Promise<void> {
    await growthApp(this.prisma, appId, country);
    await this.markets.bind(appId, country, competitorId);
  }

  async setState(
    appId: string,
    country: string,
    competitorId: string,
    active: boolean | null,
  ): Promise<void> {
    await growthApp(this.prisma, appId, country);
    await this.markets.setState(appId, country, competitorId, active);
  }
}
