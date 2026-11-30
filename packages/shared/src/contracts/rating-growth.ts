export const RATING_GROWTH_WINDOWS = [7, 30, 90] as const;
export type RatingGrowthWindow = (typeof RATING_GROWTH_WINDOWS)[number];

export const RATING_GROWTH_EVENT_TYPES = [
  'ratingPrompt',
  'release',
  'keywords',
  'storeAssets',
  'promotion',
  'featured',
  'ratingReset',
  'ratingAnomaly',
  'ratingVerified',
  'other',
] as const;
export type RatingGrowthEventType = (typeof RATING_GROWTH_EVENT_TYPES)[number];

export const RATING_GROWTH_METRICS = [
  'dpr',
  'netRatings',
  'downloads',
  'averageRating',
  'ratingCount',
] as const;
export type RatingGrowthMetric = (typeof RATING_GROWTH_METRICS)[number];

export interface RatingGrowthRange {
  from: string;
  to: string;
}

export interface RatingGrowthQuery extends RatingGrowthRange {
  country: string;
  window?: RatingGrowthWindow;
  align?: boolean;
  competitorIds?: string[];
}

export type RatingGrowthStatus =
  | 'valid'
  | 'missingRatings'
  | 'missingDownloads'
  | 'notConnected'
  | 'noCompetitorDownloads'
  | 'zeroNetRatings'
  | 'negativeNetRatings'
  | 'reset'
  | 'anomaly';

export interface RatingGrowthMeasurement {
  range: RatingGrowthRange;
  dpr: number | null;
  downloads: number | null;
  netRatings: number | null;
  ratingsPerThousand: number | null;
  ratingCount: number | null;
  averageRating: number | null;
  downloadDays: number;
  ratingDays: number;
  ratingBoundaryComplete: boolean;
  status: RatingGrowthStatus;
  lowSample: boolean;
  zeroDownloads: boolean;
}

export interface RatingGrowthPoint {
  date: string;
  week: RatingGrowthRange;
  daily: RatingGrowthMeasurement;
  weekly: RatingGrowthMeasurement | null;
  rolling: RatingGrowthMeasurement;
  observedAt: string | null;
  ratingChange: 'negative' | 'anomaly' | 'reset' | null;
}

export interface RatingGrowthApp {
  id: string;
  name: string;
  iconUrl: string | null;
  storeAppId: string;
  isOwn: boolean;
  trackedSince: string | null;
  active: boolean;
  unavailable: boolean;
  ratingAsOf: string | null;
  downloadAsOf: string | null;
  latestRatingCount: number | null;
  points: RatingGrowthPoint[];
  current: RatingGrowthMeasurement;
  previous: RatingGrowthMeasurement;
  rolling: Record<RatingGrowthWindow, RatingGrowthMeasurement>;
}

export interface RatingGrowthReport {
  country: string;
  requestedRange: RatingGrowthRange;
  snapshots: 'appStore';
  downloads: 'appStoreConnect' | null;
  own: RatingGrowthApp;
  competitors: RatingGrowthApp[];
  availableCompetitors: RatingGrowthCompetitor[];
  events: RatingGrowthEvent[];
  enrolled: boolean;
}

export interface RatingGrowthCompetitor {
  id: string;
  name: string;
  iconUrl: string | null;
  storeAppId: string;
}

export interface RatingGrowthEventInput {
  title: string;
  type: RatingGrowthEventType;
  start: string;
  end?: string | null;
  country?: string | null;
  version?: string | null;
  notes?: string | null;
}

export interface RatingGrowthEvent extends RatingGrowthEventInput {
  id: string;
  end: string | null;
  country: string | null;
  version: string | null;
  notes: string | null;
  createdBy: string;
  updatedAt: string;
}

export interface RatingGrowthRefresh {
  listings: number;
  reports: 'queued' | 'running' | 'unavailable';
}

export const RATING_GROWTH_LAGS = [0, 7, 14] as const;
export type RatingGrowthLag = (typeof RATING_GROWTH_LAGS)[number];

export interface RatingGrowthCorrelation {
  method: 'spearman';
  range: RatingGrowthRange;
  lag: RatingGrowthLag;
  samples: number;
  missingPairs: number;
  coefficient: number | null;
}
