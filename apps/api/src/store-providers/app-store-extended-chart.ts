import { OVERALL_GENRE, type CategoryCollection } from '@asobeast/shared';
import { z } from 'zod';
import type { AppStoreListResult } from './app-store.lib';
import type { Abortable } from './store-deadline';

const CHART_USER_AGENT =
  'AppStore/2.0 iOS/9.0 model/iPhone6,1 hwp/s5l8960x build/13A344 (6; dt:89)';
const TOP_URL = 'https://itunes.apple.com/WebObjects/MZStore.woa/wa/viewTop';
const LOOKUP_URL = 'https://itunes.apple.com/lookup';
const POP_ID: Record<CategoryCollection, string> = {
  free: '27',
  paid: '30',
  grossing: '38',
};

const id = z
  .union([z.string(), z.number().int()])
  .transform(String)
  .pipe(z.string().regex(/^\d+$/));
const lockup = z.object({
  name: z.string().optional(),
  artistName: z.string().optional(),
  artwork: z.object({ url: z.string() }).optional(),
  genres: z.array(z.object({ genreId: id }).partial()).optional(),
  offers: z.array(z.object({ price: z.number().optional() })).optional(),
});
const page = z.object({
  selectedChart: z.object({
    id,
    title: z.string(),
    adamIds: z.array(id),
    seeAllUrl: z.url(),
  }),
});
const chartPage = z.object({
  properties: z.object({
    'DI6.TopChartsPage.NumIdsPerChart': z.number().int().min(100).max(500),
  }),
  pageData: z.object({
    segmentedControl: z.object({
      segments: z.array(z.object({ pageData: page.optional() })),
    }),
  }),
  storePlatformData: z.object({
    lockup: z.object({ results: z.record(z.string(), z.unknown()) }),
  }),
});
const lookupPage = z.object({
  results: z.array(
    z.object({
      trackId: id,
      trackName: z.string(),
      artistName: z.string().optional(),
      artworkUrl100: z.string().optional(),
      primaryGenreId: id.optional(),
      price: z.number().optional(),
    }),
  ),
});

export interface ExtendedChartOptions extends Abortable {
  collection: CategoryCollection;
  genre: string;
  country: string;
}

type FetchText = (
  url: string,
  userAgent: string,
  signal?: AbortSignal,
) => Promise<string>;

function scopeOf({ collection, country, genre }: ExtendedChartOptions) {
  return {
    cc: country,
    genreId: genre === OVERALL_GENRE ? '36' : genre,
    popId: POP_ID[collection],
  };
}

function parseChart(body: unknown, options: ExtendedChartOptions) {
  const source = chartPage.parse(body);
  const scope = scopeOf(options);
  const selection = source.pageData.segmentedControl.segments.find(
    ({ pageData }) => {
      const chart = pageData?.selectedChart;
      if (!chart || chart.id !== scope.popId || !chart.title.includes('iPhone'))
        return false;
      const url = new URL(chart.seeAllUrl);
      return (
        url.origin === 'https://itunes.apple.com' &&
        Object.entries(scope).every(
          ([key, value]) => url.searchParams.get(key)?.toLowerCase() === value,
        )
      );
    },
  )?.pageData?.selectedChart;
  if (!selection) throw new Error('The App Store returned a different chart');
  const depth = source.properties['DI6.TopChartsPage.NumIdsPerChart'];
  const ids = selection.adamIds.slice(0, depth);
  if (ids.length === 0 || new Set(ids).size !== ids.length) {
    throw new Error('The App Store chart positions could not be verified');
  }
  return { depth, ids, lockups: source.storePlatformData.lockup.results };
}

function localListing(
  id: string,
  source: unknown,
): AppStoreListResult | undefined {
  const data = lockup.safeParse(source).data;
  if (!data?.name) return undefined;
  const price = data.offers?.[0]?.price;
  return {
    id,
    title: data.name,
    developer: data.artistName,
    icon: data.artwork?.url
      .replaceAll('{w}', '100')
      .replaceAll('{h}', '100')
      .replaceAll('{f}', 'png'),
    genreId: data.genres?.[0]?.genreId,
    free: price === undefined ? undefined : price === 0,
  };
}

const LOOKUP_BATCH_SIZE = 200;

async function fetchMissing(
  ids: string[],
  { country, signal }: ExtendedChartOptions,
  fetchText: FetchText,
): Promise<AppStoreListResult[]> {
  const entries: AppStoreListResult[] = [];
  for (let start = 0; start < ids.length; start += LOOKUP_BATCH_SIZE) {
    const batch = ids.slice(start, start + LOOKUP_BATCH_SIZE);
    const params = new URLSearchParams({
      id: batch.join(','),
      country,
      entity: 'software',
    });
    const body: unknown = JSON.parse(
      await fetchText(
        `${LOOKUP_URL}?${params.toString()}`,
        CHART_USER_AGENT,
        signal,
      ),
    );
    const result = lookupPage.parse(body);
    entries.push(
      ...result.results.map((app) => ({
        id: app.trackId,
        title: app.trackName,
        developer: app.artistName,
        icon: app.artworkUrl100,
        genreId: app.primaryGenreId,
        free: app.price === undefined ? undefined : app.price === 0,
      })),
    );
  }
  return entries;
}

export async function fetchExtendedAppleChart(
  options: ExtendedChartOptions,
  fetchText: FetchText,
): Promise<{ depth: number; entries: AppStoreListResult[] }> {
  const params = new URLSearchParams({ ...scopeOf(options), l: 'en' });
  const body: unknown = JSON.parse(
    await fetchText(
      `${TOP_URL}?${params.toString()}`,
      CHART_USER_AGENT,
      options.signal,
    ),
  );
  const { depth, ids, lockups } = parseChart(body, options);
  const entries = new Map<string, AppStoreListResult>();
  const missing: string[] = [];
  for (const id of ids) {
    const app = localListing(id, lockups[id]);
    if (app) entries.set(id, app);
    else missing.push(id);
  }
  for (const app of await fetchMissing(missing, options, fetchText)) {
    entries.set(String(app.id), app);
  }
  return {
    depth,
    entries: ids.map((id) => entries.get(id) ?? { id, title: id }),
  };
}
