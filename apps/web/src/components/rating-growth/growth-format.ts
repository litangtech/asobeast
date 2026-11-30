import type {
  RatingGrowthEventType,
  RatingGrowthMeasurement,
  RatingGrowthMetric,
  RatingGrowthStatus,
} from "@asobeast/shared";
import { formatNumber } from "@/lib/format";

export const GROWTH_METRIC_LABELS: Record<RatingGrowthMetric, string> = {
  dpr: "DPR",
  netRatings: "Net new ratings",
  downloads: "Downloads",
  averageRating: "Average rating",
  ratingCount: "Total ratings",
};

const STATUS_LABELS: Record<RatingGrowthStatus, string> = {
  valid: "Available",
  missingRatings: "Rating history is incomplete",
  missingDownloads: "Download reports are incomplete",
  notConnected: "Connect App Store Connect for downloads",
  noCompetitorDownloads: "Competitor downloads unavailable",
  zeroNetRatings: "No net new ratings in this period",
  negativeNetRatings: "Ratings fell in this period",
  reset: "This period crosses a rating reset",
  anomaly: "An unusual rating change needs review",
};

export function growthStatus(measure: RatingGrowthMeasurement): string {
  return STATUS_LABELS[measure.status];
}

export function growthValue(
  metric: RatingGrowthMetric,
  value: number | null,
): string {
  if (value === null) return "—";
  if (metric === "dpr") return value.toFixed(1);
  if (metric === "averageRating") return Number(value.toFixed(2)).toString();
  return formatNumber(value);
}

export function growthDelta(
  current: number | null,
  previous: number | null,
  metric: RatingGrowthMetric,
): number | null {
  if (current === null || previous === null) return null;
  return metric === "averageRating"
    ? current - previous
    : previous === 0
      ? null
      : (100 * (current - previous)) / previous;
}

export const GROWTH_EVENT_LABELS: Record<RatingGrowthEventType, string> = {
  ratingPrompt: "Rating prompt",
  release: "App release",
  keywords: "Keyword change",
  storeAssets: "Store asset change",
  promotion: "Promotion",
  featured: "Store featuring",
  ratingReset: "Rating reset",
  ratingAnomaly: "Rating anomaly",
  ratingVerified: "Verified rating change",
  other: "Other",
};
