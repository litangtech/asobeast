import { fetchExtendedAppleChart } from './app-store-extended-chart';

const options = {
  country: 'jp',
  genre: '6015',
  collection: 'grossing' as const,
};
const ids = Array.from({ length: 210 }, (_, index) => String(index + 1));
const scope =
  'https://itunes.apple.com/WebObjects/MZStore.woa/wa/viewTop?cc=jp&genreId=6015&popId=38';

const chart = (seeAllUrl = scope, ranks = ids) =>
  JSON.stringify({
    properties: { 'DI6.TopChartsPage.NumIdsPerChart': 200 },
    pageData: {
      segmentedControl: {
        segments: [
          {
            pageData: {
              selectedChart: {
                id: '38',
                title: 'Top Grossing iPhone Apps',
                adamIds: ranks,
                seeAllUrl,
              },
            },
          },
        ],
      },
    },
    storePlatformData: {
      lockup: { results: { '1': { name: 'First app', artistName: 'Apple' } } },
    },
  });

describe('fetchExtendedAppleChart', () => {
  it('keeps the store order beyond 100 even when lookup omits or reorders apps', async () => {
    const fetchText = jest
      .fn<Promise<string>, [string, string, AbortSignal?]>()
      .mockResolvedValueOnce(chart())
      .mockResolvedValueOnce(
        JSON.stringify({
          results: [
            { trackId: 128, trackName: 'MoneyTrack', price: 0 },
            { trackId: 2, trackName: 'Second app' },
          ],
        }),
      );
    const result = await fetchExtendedAppleChart(options, fetchText);

    expect(result.depth).toBe(200);
    expect(result.entries).toHaveLength(200);
    expect(result.entries[0]).toMatchObject({ id: '1', title: 'First app' });
    expect(result.entries[1]).toMatchObject({ id: '2', title: 'Second app' });
    expect(result.entries[2]).toEqual({ id: '3', title: '3' });
    expect(result.entries[127]).toMatchObject({
      id: '128',
      title: 'MoneyTrack',
    });
    expect(fetchText.mock.calls[1][0]).toContain('country=jp');
  });

  it('rejects a result scoped to another country', async () => {
    const fetchText = jest
      .fn()
      .mockResolvedValue(chart(scope.replace('cc=jp', 'cc=us')));
    await expect(fetchExtendedAppleChart(options, fetchText)).rejects.toThrow(
      'different chart',
    );
    expect(fetchText).toHaveBeenCalledTimes(1);
  });

  it('rejects ambiguous positions when an identifier repeats', async () => {
    const fetchText = jest
      .fn()
      .mockResolvedValue(
        chart(scope, [...ids.slice(0, 30), '1', ...ids.slice(31)]),
      );
    await expect(fetchExtendedAppleChart(options, fetchText)).rejects.toThrow(
      'positions could not be verified',
    );
  });
});
