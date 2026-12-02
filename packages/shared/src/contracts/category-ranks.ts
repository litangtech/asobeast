export const CATEGORY_COLLECTIONS = ['free', 'paid', 'grossing'] as const;
export type CategoryCollection = (typeof CATEGORY_COLLECTIONS)[number];

export const OVERALL_GENRE = 'overall';

export interface CategoryRankPoint {
  date: string;
  depth?: number;
  position: number | null;
}

export interface CategoryRankSeriesItem {
  collection: CategoryCollection;
  genre: string;
  genreName: string;
  current: number | null;
  depth?: number;
  points: CategoryRankPoint[];
}

export interface CategoryRankSeries {
  series: CategoryRankSeriesItem[];
}

export interface MarketCategoryCapture {
  date: string;
  position: number | null;
  depth: number;
  listsNoApps: boolean;
}

export interface MarketCategoryRank {
  country: string;
  chart: {
    collection: 'free' | 'paid';
    genre: string;
    genreName: string;
  } | null;
  capture: MarketCategoryCapture | null;
  grossing?: MarketCategoryCapture | null;
}

export interface MarketCategoryRanks {
  markets: MarketCategoryRank[];
}
