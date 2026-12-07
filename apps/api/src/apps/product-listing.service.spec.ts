import type { PrismaService } from '../prisma/prisma.service';
import type { ProxyEgress } from '../store-providers/egress/proxy-egress.service';
import type { StoreProviderRegistry } from '../store-providers/store-provider.registry';
import { ProductListingService } from './product-listing.service';

const query = {
  store: 'APP_STORE',
  country: 'de',
  storeAppId: '1044867788',
  localization: 'de',
} as const;

function setup() {
  const findFirst = jest.fn();
  const getApp = jest.fn();
  const spend = jest.fn(() => Promise.resolve());
  const through = jest.fn(
    (_store: string, _market: string, work: () => Promise<unknown>) => work(),
  );
  const service = new ProductListingService(
    { appSnapshot: { findFirst } } as unknown as PrismaService,
    { get: () => ({ getApp }) } as unknown as StoreProviderRegistry,
    { through } as unknown as ProxyEgress,
  );
  return { service, findFirst, getApp, spend };
}

describe('ProductListingService', () => {
  it('reuses only a matching market and language snapshot without spending a store lookup', async () => {
    const { service, findFirst, getApp, spend } = setup();
    findFirst.mockResolvedValue({
      title: 'Deutscher Titel',
      subtitle: 'Sprachfassung',
      description: 'Gespeicherter Text',
      capturedAt: new Date('2026-12-02T00:00:00.000Z'),
      raw: {},
      app: { iconUrl: null },
    });

    await expect(service.read(query, spend)).resolves.toMatchObject({
      description: 'Gespeicherter Text',
      country: 'de',
      localization: 'de',
      source: 'snapshot',
    });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          localization: 'de',
          app: { store: 'APP_STORE', storeAppId: query.storeAppId },
          OR: [
            { country: null, app: { country: 'de' } },
            { country: 'de', app: { country: { not: 'de' } } },
          ],
        },
      }),
    );
    expect(spend).not.toHaveBeenCalled();
    expect(getApp).not.toHaveBeenCalled();
  });

  it('reads an untracked product from the selected storefront after spending one lookup', async () => {
    const { service, findFirst, getApp, spend } = setup();
    findFirst.mockResolvedValue(null);
    getApp.mockResolvedValue({
      title: 'Deutscher Titel',
      description: 'Live-Text',
      raw: {},
    });

    await expect(service.read(query, spend)).resolves.toMatchObject({
      description: 'Live-Text',
      country: 'de',
      localization: 'de',
      source: 'store',
    });
    expect(spend).toHaveBeenCalledTimes(1);
    expect(getApp).toHaveBeenCalledWith(query.storeAppId, 'de', 'de');
  });

  it('rejects an unrelated storefront language before any read', async () => {
    const { service, findFirst, getApp, spend } = setup();

    await expect(
      service.read({ ...query, localization: 'ja' }, spend),
    ).rejects.toThrow(
      'This localization is not used by the selected storefront',
    );
    expect(findFirst).not.toHaveBeenCalled();
    expect(getApp).not.toHaveBeenCalled();
    expect(spend).not.toHaveBeenCalled();
  });
});
