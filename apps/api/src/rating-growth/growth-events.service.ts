import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  utcDayOf,
  type RatingGrowthEvent as EventItem,
  type RatingGrowthEventInput,
  type RatingGrowthRange,
} from '@asobeast/shared';
import type { RatingGrowthEvent } from '@prisma/client';
import { WorkspaceContext } from '../common/tenancy/workspace-context';
import { PrismaService } from '../prisma/prisma.service';
import { growthDate } from './growth-measurements';
import { growthApp, lockGrowthApp } from './growth-market';

const eventItem = (row: RatingGrowthEvent): EventItem => ({
  id: row.id,
  title: row.title,
  type: row.type as EventItem['type'],
  start: utcDayOf(row.start),
  end: row.end && utcDayOf(row.end),
  country: row.country,
  version: row.version,
  notes: row.notes,
  createdBy: row.createdBy,
  updatedAt: row.updatedAt.toISOString(),
});

@Injectable()
export class GrowthEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspace: WorkspaceContext,
  ) {}

  async list(
    appId: string,
    country: string,
    range: RatingGrowthRange,
  ): Promise<EventItem[]> {
    const from = growthDate(range.from);
    const rows = await this.prisma.ratingGrowthEvent.findMany({
      where: {
        appId,
        deletedAt: null,
        start: { lte: growthDate(range.to) },
        AND: [
          { OR: [{ country }, { country: null }] },
          { OR: [{ end: { gte: from } }, { end: null, start: { gte: from } }] },
        ],
      },
      orderBy: [{ start: 'desc' }, { id: 'asc' }],
    });
    return rows.map(eventItem);
  }

  async save(
    appId: string,
    actor: string,
    input: RatingGrowthEventInput,
    id?: string,
  ): Promise<EventItem> {
    await growthApp(this.prisma, appId, input.country ?? undefined);
    if (input.end && input.end < input.start) {
      throw new BadRequestException('An event cannot end before it starts');
    }
    const data = {
      title: input.title,
      type: input.type,
      start: growthDate(input.start),
      end: input.end ? growthDate(input.end) : null,
      country: input.country ?? null,
      version: input.version || null,
      notes: input.notes || null,
      updatedBy: actor,
    };
    const workspaceId = this.workspace.require('rating growth event');
    return this.prisma.withTransaction(async (tx) => {
      await lockGrowthApp(tx, appId);
      if (!id) {
        const count = await tx.ratingGrowthEvent.count({
          where: { appId, deletedAt: null },
        });
        if (count >= 500)
          throw new BadRequestException(
            'An app can have up to 500 rating growth events',
          );
        return eventItem(
          await tx.ratingGrowthEvent.create({
            data: { ...data, appId, workspaceId, createdBy: actor },
          }),
        );
      }
      const row = await tx.ratingGrowthEvent.findFirst({
        where: { id, appId, deletedAt: null },
      });
      if (!row) throw new NotFoundException('Rating growth event not found');
      return eventItem(
        await tx.ratingGrowthEvent.update({ where: { id }, data }),
      );
    });
  }

  async remove(appId: string, id: string, actor: string): Promise<void> {
    await growthApp(this.prisma, appId);
    await this.prisma.withTransaction(async (tx) => {
      await lockGrowthApp(tx, appId);
      const { count } = await tx.ratingGrowthEvent.updateMany({
        where: { appId, id, deletedAt: null },
        data: { deletedAt: new Date(), updatedBy: actor },
      });
      if (!count) throw new NotFoundException('Rating growth event not found');
    });
  }
}
