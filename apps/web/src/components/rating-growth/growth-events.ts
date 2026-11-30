import type {
  AppAnnotationItem,
  RatingGrowthEvent,
  RatingGrowthRange,
} from "@asobeast/shared";

export function growthAnnotations(
  events: RatingGrowthEvent[],
  range: RatingGrowthRange,
): AppAnnotationItem[] {
  const days = new Map<string, RatingGrowthEvent[]>();
  for (const event of events) {
    const starts = event.start < range.from ? range.from : event.start;
    const ends = event.end && event.end > range.to ? range.to : event.end;
    for (const day of new Set([starts, ends])) {
      if (!day || day < range.from || day > range.to) continue;
      const group = days.get(day);
      if (group) group.push(event);
      else days.set(day, [event]);
    }
  }
  return [...days]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, group]) => ({
      id: date,
      appId: "",
      date,
      label: group.map((event) => event.title).join(" · "),
      market: null,
      tag: null,
      createdAt: group[0].updatedAt,
    }));
}
