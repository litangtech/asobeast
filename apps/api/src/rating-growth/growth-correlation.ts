import {
  addUtcDays,
  type RankingPoint,
  type RatingGrowthCorrelation,
  type RatingGrowthLag,
  type RatingGrowthPoint,
  type RatingGrowthRange,
} from '@asobeast/shared';

function ranks(values: number[]) {
  const sorted = values
    .map((value, index) => ({ value, index }))
    .sort((a, b) => a.value - b.value);
  const result = new Array<number>(values.length);
  for (let first = 0; first < sorted.length;) {
    let end = first + 1;
    while (end < sorted.length && sorted[end].value === sorted[first].value)
      end += 1;
    for (let i = first; i < end; i += 1)
      result[sorted[i].index] = (first + end + 1) / 2;
    first = end;
  }
  return result;
}

function coefficient(left: number[], right: number[]): number | null {
  const xs = ranks(left);
  const ys = ranks(right);
  const mean = (xs.length + 1) / 2;
  let cross = 0;
  let xSq = 0;
  let ySq = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const x = xs[i] - mean;
    const y = ys[i] - mean;
    cross += x * y;
    xSq += x * x;
    ySq += y * y;
  }
  return xSq && ySq
    ? Math.max(-1, Math.min(1, cross / Math.sqrt(xSq * ySq)))
    : null;
}

export function growthCorrelation(
  ratings: RatingGrowthPoint[],
  rankings: RankingPoint[],
  range: RatingGrowthRange,
  lag: RatingGrowthLag,
): RatingGrowthCorrelation {
  const history = new Map(
    rankings.map(({ date, position }) => [date, position]),
  );
  const counts: number[] = [];
  const changes: number[] = [];
  let total = 0;
  for (const point of ratings) {
    const day = addUtcDays(point.date, lag);
    if (day < range.from || day > range.to) continue;
    total += 1;
    const current = history.get(day);
    const before = history.get(addUtcDays(day, -1));
    if (
      current == null ||
      before == null ||
      point.daily.netRatings === null ||
      point.daily.status === 'anomaly' ||
      point.daily.status === 'reset'
    )
      continue;
    counts.push(point.daily.netRatings);
    changes.push(before - current);
  }
  return {
    method: 'spearman',
    range,
    lag,
    samples: counts.length,
    missingPairs: total - counts.length,
    coefficient: counts.length < 30 ? null : coefficient(counts, changes),
  };
}
