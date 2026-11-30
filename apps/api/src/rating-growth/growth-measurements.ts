import {
  addUtcDays,
  RATING_GROWTH_WINDOWS,
  utcDayOf,
  type RatingGrowthMeasurement,
  type RatingGrowthPoint,
  type RatingGrowthRange,
  type RatingGrowthStatus,
  type RatingGrowthWindow,
} from '@asobeast/shared';

export interface RatingObservation {
  capturedAt: Date;
  ratingCount: number | null;
  ratingAvg: number | null;
}

type Break = 'reset' | 'anomaly';
export type RatingNote = Break | 'verified';
type MissingDownloads =
  'missingDownloads' | 'notConnected' | 'noCompetitorDownloads';

export interface GrowthHistory {
  ratings: ReadonlyMap<string, RatingObservation>;
  downloads: ReadonlyMap<string, number>;
  notes: ReadonlyMap<string, Break | 'negative'>;
  missingDownloads: MissingDownloads;
}

const DAY_MS = 86_400_000;
const SAMPLE_MINIMUM = 10;

export const growthDate = (date: string): Date =>
  new Date(date + 'T00:00:00.000Z');

export function rangeLength({ from, to }: RatingGrowthRange): number {
  return 1 + (growthDate(to).getTime() - growthDate(from).getTime()) / DAY_MS;
}

const daysOf = (range: RatingGrowthRange): string[] =>
  Array.from({ length: rangeLength(range) }, (_, index) =>
    addUtcDays(range.from, index),
  );

export const endingOn = (to: string, length: number): RatingGrowthRange => ({
  from: addUtcDays(to, 1 - length),
  to,
});

export const preceding = (range: RatingGrowthRange): RatingGrowthRange =>
  endingOn(addUtcDays(range.from, -1), rangeLength(range));

export function dailyRatings(
  rows: RatingObservation[],
): Map<string, RatingObservation> {
  const days = new Map<string, RatingObservation>();
  for (const row of rows) {
    if (row.ratingCount === null && row.ratingAvg === null) continue;
    const day = utcDayOf(row.capturedAt);
    const selected = days.get(day);
    if (!selected || selected.capturedAt < row.capturedAt) days.set(day, row);
  }
  return days;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return (sorted[middle] + sorted[Math.ceil(sorted.length / 2) - 1]) / 2;
}

function changes(ratings: ReadonlyMap<string, RatingObservation>) {
  return [...ratings.keys()].sort().flatMap((day) => {
    const current = ratings.get(day)?.ratingCount;
    const previous = ratings.get(addUtcDays(day, -1))?.ratingCount;
    return current == null || previous == null
      ? []
      : [{ day, delta: current - previous }];
  });
}

export function ratingNotes(
  ratings: ReadonlyMap<string, RatingObservation>,
  manual: ReadonlyMap<string, RatingNote>,
): Map<string, Break | 'negative'> {
  const notes = new Map<string, Break | 'negative'>();
  for (const [day, note] of manual)
    if (note !== 'verified') notes.set(day, note);
  const recent: number[] = [];
  for (const { day, delta } of changes(ratings)) {
    const baseline = median(recent);
    const decision = manual.get(day);
    if (decision === 'reset') recent.length = 0;
    if (decision === 'reset' || decision === 'anomaly') continue;
    if (
      decision !== 'verified' &&
      baseline !== null &&
      Math.abs(delta) >= 50 &&
      Math.abs(delta) > 5 * baseline
    ) {
      notes.set(day, 'anomaly');
      continue;
    }
    if (delta < 0) notes.set(day, 'negative');
    recent.push(Math.abs(delta));
    if (recent.length > 14) recent.shift();
  }
  return notes;
}

function statusOf(
  boundaries: { reset: boolean; anomaly: boolean },
  net: number | null,
  downloads: number | null,
  missing: MissingDownloads,
): RatingGrowthStatus {
  if (boundaries.reset) return 'reset';
  if (boundaries.anomaly) return 'anomaly';
  if (net === null) return 'missingRatings';
  if (net === 0) return 'zeroNetRatings';
  if (net < 0) return 'negativeNetRatings';
  return downloads === null ? missing : 'valid';
}

function intervalCoverage(history: GrowthHistory, days: string[]) {
  let downloadDays = 0;
  let ratingDays = 0;
  let total = 0;
  let reset = false;
  let anomaly = false;
  for (const day of days) {
    const downloads = history.downloads.get(day);
    if (downloads !== undefined) {
      downloadDays += 1;
      total += downloads;
    }
    if (history.ratings.get(day)?.ratingCount != null) ratingDays += 1;
    const note = history.notes.get(day);
    reset ||= note === 'reset';
    anomaly ||= note === 'anomaly';
  }
  const downloads =
    downloadDays === days.length && Number.isSafeInteger(total) ? total : null;
  return { reset, anomaly, downloads, ratingDays, downloadDays };
}

function ratingRates(
  downloads: number | null,
  netRatings: number | null,
  status: RatingGrowthStatus,
) {
  if (downloads === null || netRatings === null || status === 'anomaly') {
    return { dpr: null, ratingsPerThousand: null };
  }
  return {
    dpr: netRatings > 0 && status === 'valid' ? downloads / netRatings : null,
    ratingsPerThousand: downloads > 0 ? (1000 * netRatings) / downloads : null,
  };
}

export function measureGrowth(
  history: GrowthHistory,
  range: RatingGrowthRange,
): RatingGrowthMeasurement {
  const first =
    history.ratings.get(addUtcDays(range.from, -1))?.ratingCount ?? null;
  const last = history.ratings.get(range.to);
  const count = last?.ratingCount ?? null;
  const boundaryComplete = first !== null && count !== null;
  const coverage = intervalCoverage(history, daysOf(range));
  const { downloads, reset, ratingDays, downloadDays } = coverage;
  const netRatings = boundaryComplete && !reset ? count - first : null;
  const status = statusOf(
    coverage,
    netRatings,
    downloads,
    history.missingDownloads,
  );
  return {
    range,
    ...ratingRates(downloads, netRatings, status),
    downloads,
    netRatings,
    ratingCount: count,
    averageRating: last?.ratingAvg ?? null,
    downloadDays,
    ratingDays,
    ratingBoundaryComplete: boundaryComplete,
    status,
    lowSample:
      netRatings !== null && netRatings > 0 && netRatings < SAMPLE_MINIMUM,
    zeroDownloads: downloads === 0,
  };
}

function weekOf(date: string, range: RatingGrowthRange): RatingGrowthRange {
  const offset = (growthDate(date).getUTCDay() + 6) % 7;
  const monday = addUtcDays(date, -offset);
  const sunday = addUtcDays(monday, 6);
  return {
    from: monday < range.from ? range.from : monday,
    to: sunday > range.to ? range.to : sunday,
  };
}

export function growthSeries(
  history: GrowthHistory,
  range: RatingGrowthRange,
  window: RatingGrowthWindow,
): RatingGrowthPoint[] {
  return daysOf(range).map((date) => {
    const week = weekOf(date, range);
    return {
      date,
      week,
      daily: measureGrowth(history, { from: date, to: date }),
      weekly: date === week.to ? measureGrowth(history, week) : null,
      rolling: measureGrowth(history, endingOn(date, window)),
      observedAt: history.ratings.get(date)?.capturedAt.toISOString() ?? null,
      ratingChange: history.notes.get(date) ?? null,
    };
  });
}

export function rollingGrowth(history: GrowthHistory, to: string) {
  const [week, month, quarter] = RATING_GROWTH_WINDOWS;
  return {
    [week]: measureGrowth(history, endingOn(to, week)),
    [month]: measureGrowth(history, endingOn(to, month)),
    [quarter]: measureGrowth(history, endingOn(to, quarter)),
  };
}

export function latestCommonDay(
  history: GrowthHistory,
  to: string,
): string | null {
  return (
    [...history.downloads.keys()]
      .filter(
        (day) => day <= to && history.ratings.get(day)?.ratingCount != null,
      )
      .sort()
      .at(-1) ?? null
  );
}
