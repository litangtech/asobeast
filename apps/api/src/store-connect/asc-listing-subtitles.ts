import { Injectable } from '@nestjs/common';
import { App, Store } from '@prisma/client';
import { AppStoreLocalization, normalizeText } from '@asobeast/shared';
import { storeDeadline } from '../store-providers/store-deadline';
import type { NormalizedApp } from '../store-providers/types';
import type { AscAppInfoLocalization } from './asc-listing-api';
import { localizationOfAscLocale } from './asc-locales';
import { StoreConnectionService } from './store-connection.service';

const SUBTITLE_READ_TIMEOUT_MS = 5_000;

@Injectable()
export class AscListingSubtitles {
  constructor(private readonly connections: StoreConnectionService) {}

  async forApp(
    app: Pick<App, 'store' | 'isCompetitor' | 'storeAppId'>,
  ): Promise<AscAppInfoLocalization[]> {
    if (app.store !== Store.APP_STORE || app.isCompetitor) return [];
    try {
      const connection = await this.connections.openAppStoreListing();
      if (!connection || connection.status !== 'active') return [];
      const timeout = AbortSignal.timeout(SUBTITLE_READ_TIMEOUT_MS);
      const deadline = storeDeadline().signal;
      return await connection.api.liveAppInfoLocalizations(
        app.storeAppId,
        deadline ? AbortSignal.any([deadline, timeout]) : timeout,
      );
    } catch {
      return [];
    }
  }
}

export function withAscSubtitle(
  listing: NormalizedApp,
  localization: AppStoreLocalization,
  localizations: readonly AscAppInfoLocalization[],
): NormalizedApp {
  const translated = localizations.find(
    ({ locale, name }) =>
      localizationOfAscLocale(locale) === localization &&
      normalizeText(name) === normalizeText(listing.title),
  );
  if (!translated) return listing;

  return {
    ...listing,
    subtitle: translated.subtitle?.trim() || undefined,
    subtitleUnavailable: false,
  };
}
