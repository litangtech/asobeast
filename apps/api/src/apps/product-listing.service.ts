import { BadRequestException, Injectable } from '@nestjs/common';
import {
  assertStorefront,
  ProductListing,
  keywordFieldLocalizations,
  parseStoreUrl,
} from '@asobeast/shared';
import { PrismaService } from '../prisma/prisma.service';
import { ProxyEgress } from '../store-providers/egress/proxy-egress.service';
import { ownSubtitle } from '../store-providers/own-subtitle';
import { releaseNotesFor } from '../store-providers/raw-facts';
import { StoreProviderRegistry } from '../store-providers/store-provider.registry';
import { ProductListingQueryDto } from './dto/product-listing-query.dto';
import { latestListingForAppMarket, NEWEST_FIRST } from './listing';

function validateListingQuery({
  store,
  country,
  storeAppId,
  localization,
}: ProductListingQueryDto): void {
  assertStorefront(store, country);
  const identity = parseStoreUrl(storeAppId);
  if (identity.store !== store || identity.storeAppId !== storeAppId) {
    throw new BadRequestException('Invalid app identifier');
  }
  if (
    localization &&
    (store !== 'APP_STORE' ||
      !keywordFieldLocalizations(country).includes(localization))
  ) {
    throw new BadRequestException(
      'This localization is not used by the selected storefront',
    );
  }
}

@Injectable()
export class ProductListingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: StoreProviderRegistry,
    private readonly egress: ProxyEgress,
  ) {}

  async read(
    query: ProductListingQueryDto,
    spend: () => Promise<void>,
  ): Promise<ProductListing> {
    validateListingQuery(query);
    const { store, country, localization, storeAppId } = query;
    const captured = await this.prisma.appSnapshot.findFirst({
      where: {
        ...latestListingForAppMarket(country, localization ?? null).where,
        app: { store, storeAppId },
      },
      orderBy: NEWEST_FIRST,
      select: {
        title: true,
        subtitle: true,
        summary: true,
        description: true,
        version: true,
        raw: true,
        capturedAt: true,
        app: { select: { iconUrl: true } },
      },
    });
    const listing = captured ?? (await this.lookup(query, spend));
    return {
      title: listing.title,
      subtitle: ownSubtitle(store, listing),
      shortDescription: listing.summary ?? null,
      description: listing.description,
      releaseNotes: releaseNotesFor(store, listing.raw),
      iconUrl:
        ('app' in listing ? listing.app.iconUrl : listing.iconUrl) ?? null,
      version: listing.version ?? null,
      country,
      localization: localization ?? null,
      capturedAt: (captured?.capturedAt ?? new Date()).toISOString(),
      source: captured ? 'snapshot' : 'store',
    };
  }

  private async lookup(
    { store, country, storeAppId, localization }: ProductListingQueryDto,
    spend: () => Promise<void>,
  ) {
    await spend();
    return this.egress.through(
      store,
      country,
      () => this.registry.get(store).getApp(storeAppId, country, localization),
      { waitForLocal: false },
    );
  }
}
