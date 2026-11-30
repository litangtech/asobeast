import { addUtcDays } from '@asobeast/shared';
import { growthCorrelation } from './growth-correlation';
import { dailyRatings, growthSeries } from './growth-measurements';

const start = '2026-06-01';
const range = { from: addUtcDays(start, 1), to: addUtcDays(start, 31) };
const month = Array.from({ length: 32 }, (_, index) => ({
  date: addUtcDays(start, index),
  position: 1000 - (index * (index + 1)) / 2,
  depth: 1000,
}));
const ratings = dailyRatings(
  month.map(({ date, position }) => ({
    capturedAt: new Date(date + 'T03:00:00Z'),
    ratingCount: 10000 - position,
    ratingAvg: 4.5,
  })),
);
const series = growthSeries(
  {
    ratings,
    downloads: new Map(),
    notes: new Map(),
    missingDownloads: 'notConnected',
  },
  range,
  7,
);

describe('rating and ranking correlation', () => {
  it('uses rank improvements and produces a positive coefficient with paired days', () => {
    expect(growthCorrelation(series, month, range, 0)).toMatchObject({
      method: 'spearman',
      samples: 31,
      missingPairs: 0,
      coefficient: 1,
    });
  });

  it('omits unranked days and waits for enough valid pairs', () => {
    const rankings = month.map((row, index) => ({
      ...row,
      position: index === 5 ? null : row.position,
    }));
    expect(growthCorrelation(series, rankings, range, 0)).toMatchObject({
      samples: 29,
      missingPairs: 2,
      coefficient: null,
    });
  });
});
