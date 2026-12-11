import type { PrismaService } from '../prisma/prisma.service';
import { MarketCategoryRanksService } from './market-category-ranks.service';

const day = (date: string): Date => new Date(`${date}T00:00:00.000Z`);

const setup = () => {
  const findApp = jest.fn().mockResolvedValue({
    id: 'app-1',
    store: 'APP_STORE',
    storeAppId: '123',
    country: 'us',
    unlistedMarkets: [],
  });
  const findListing = jest.fn().mockResolvedValue({
    raw: { primaryGenreId: 6015, primaryGenreName: 'Finance', price: 0 },
  });
  const findCharts = jest.fn().mockResolvedValue([
    { collection: 'free', date: day('2026-12-01'), depth: 100, entries: [] },
    {
      collection: 'free',
      date: day('2026-12-02'),
      depth: 200,
      entries: [{ position: 128 }],
    },
  ]);
  const prisma = {
    app: { findFirst: findApp },
    appSnapshot: { findFirst: findListing },
    chartCapture: { findMany: findCharts },
  } as unknown as PrismaService;
  return {
    service: new MarketCategoryRanksService(prisma),
    findListing,
    findCharts,
  };
};

describe('market category rank history', () => {
  it('reads the selected market and keeps the depth of each actual capture', async () => {
    const { service, findListing, findCharts } = setup();
    const result = await service.history(
      'app-1',
      { country: 'jp', from: '2026-12-01', to: '2026-12-03' },
      () => Promise.resolve({ series: [] }),
    );
    expect(findListing).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { appId: 'app-1', country: 'jp', localization: null },
      }),
    );
    expect(findCharts).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [
            {
              store: 'APP_STORE',
              country: 'jp',
              genre: '6015',
              collection: 'free',
              device: 'iphone',
            },
            {
              store: 'APP_STORE',
              country: 'jp',
              genre: '6015',
              collection: 'grossing',
              device: 'iphone',
            },
          ],
          date: { gte: day('2026-12-01'), lte: day('2026-12-03') },
          entries: { some: {} },
        },
      }),
    );
    expect(result).toEqual({
      series: [
        {
          collection: 'free',
          genre: '6015',
          genreName: 'Finance',
          current: 128,
          depth: 200,
          points: [
            { date: '2026-12-01', depth: 100, position: null },
            { date: '2026-12-02', depth: 200, position: 128 },
          ],
        },
      ],
    });
  });

  it('keeps the existing history for an explicit home market', async () => {
    const { service, findListing } = setup();
    const existing = jest.fn().mockResolvedValue({ series: [] });
    await expect(
      service.history('app-1', { country: 'us' }, existing),
    ).resolves.toEqual({ series: [] });
    expect(existing).toHaveBeenCalledTimes(1);
    expect(findListing).not.toHaveBeenCalled();
  });
});
