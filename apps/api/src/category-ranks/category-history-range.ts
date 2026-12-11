import { addDays, utcToday } from '../analytics/analytics.support';
import type { CategoryRankHistoryQueryDto } from './dto/category-rank-history-query.dto';

export function categoryHistoryRange({
  from,
  to,
}: CategoryRankHistoryQueryDto): { gte: Date; lte: Date } {
  const lte = to ? new Date(to) : utcToday();
  const earliest = addDays(lte, -365);
  const requested = from ? new Date(from) : addDays(lte, -90);
  return { gte: requested < earliest ? earliest : requested, lte };
}
