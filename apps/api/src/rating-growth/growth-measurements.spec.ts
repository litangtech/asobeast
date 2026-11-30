import {
  dailyRatings,
  measureGrowth,
  ratingNotes,
  growthSeries,
  type GrowthHistory,
  type RatingNote,
} from './growth-measurements';

const first = '2026-06-01';
const second = '2026-06-02';
const third = '2026-06-03';

function history(
  counts: Array<[string, number]>,
  downloads: Array<[string, number]> = [],
  manual: Array<[string, RatingNote]> = [],
): GrowthHistory {
  const ratings = dailyRatings(
    counts.map(([date, ratingCount]) => ({
      capturedAt: new Date(date + 'T03:00:00Z'),
      ratingCount,
      ratingAvg: 4.8,
    })),
  );
  return {
    ratings,
    downloads: new Map(downloads),
    notes: ratingNotes(ratings, new Map(manual)),
    missingDownloads: 'missingDownloads',
  };
}

describe('rating growth measurements', () => {
  it('uses the ratio of sums rather than the average of daily ratios', () => {
    const input = history(
      [
        [first, 100],
        [second, 110],
        [third, 120],
      ],
      [
        [second, 100],
        [third, 900],
      ],
    );
    expect(measureGrowth(input, { from: second, to: third })).toMatchObject({
      netRatings: 20,
      downloads: 1000,
      dpr: 50,
      ratingsPerThousand: 20,
      status: 'valid',
    });
  });

  it('holds DPR when a download is missing while retaining valid rating growth', () => {
    const input = history(
      [
        [first, 100],
        [third, 120],
      ],
      [[third, 500]],
    );
    expect(measureGrowth(input, { from: second, to: third })).toMatchObject({
      netRatings: 20,
      downloads: null,
      dpr: null,
      ratingDays: 1,
      downloadDays: 1,
    });
    expect(
      growthSeries(input, { from: second, to: third }, 7).map(
        ({ daily }) => daily.netRatings,
      ),
    ).toEqual([null, null]);
  });

  it.each([
    [100, 0, null, 'zeroNetRatings'],
    [80, 0, null, 'negativeNetRatings'],
    [150, 0, 0, 'valid'],
    [150, 5000, 100, 'valid'],
  ])(
    'handles ending count %i and downloads %i',
    (count, download, dpr, status) => {
      const input = history(
        [
          [first, 100],
          [second, count],
        ],
        [[second, download]],
      );
      expect(measureGrowth(input, { from: second, to: second })).toMatchObject({
        dpr,
        status,
      });
    },
  );

  it('blocks a confirmed reset and allows a verified large change', () => {
    const rows: Array<[string, number]> = [
      [first, 100],
      [second, 101],
      [third, 201],
    ];
    const downloads: Array<[string, number]> = [[third, 1000]];
    const range = { from: third, to: third };
    expect(measureGrowth(history(rows, downloads), range)).toMatchObject({
      netRatings: 100,
      dpr: null,
      status: 'anomaly',
    });
    expect(
      measureGrowth(history(rows, downloads, [[third, 'reset']]), range),
    ).toMatchObject({ netRatings: null, dpr: null, status: 'reset' });
    expect(
      measureGrowth(history(rows, downloads, [[third, 'verified']]), range),
    ).toMatchObject({ netRatings: 100, dpr: 10, status: 'valid' });
  });
});
