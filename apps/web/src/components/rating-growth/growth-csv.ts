import type {
  RatingGrowthMeasurement,
  RatingGrowthReport,
} from "@asobeast/shared";
import { csvFilename, downloadCsv, toCsv } from "@/lib/csv";

function fields(item: RatingGrowthMeasurement) {
  return [
    item.range.from,
    item.range.to,
    item.ratingCount,
    item.averageRating,
    item.netRatings,
    item.downloads,
    item.dpr,
    item.ratingsPerThousand,
    item.status,
    item.ratingDays,
    item.downloadDays,
  ];
}

export function exportRatingGrowth(
  report: RatingGrowthReport,
  weekly: boolean,
) {
  const apps = [report.own, ...report.competitors];
  const rows = apps.flatMap((app) => {
    const identity = [
      app.id,
      app.name,
      report.country,
      "appStore",
      app.isOwn ? report.downloads : null,
      "false",
    ];
    return [
      [...identity, "period", null, ...fields(app.current)],
      ...app.points.flatMap((point) => {
        const value = weekly ? point.weekly : point.daily;
        const observations = value
          ? [
              [
                ...identity,
                weekly ? "week" : "day",
                point.observedAt,
                ...fields(value),
              ],
            ]
          : [];
        return [
          ...observations,
          [...identity, "rolling", point.observedAt, ...fields(point.rolling)],
        ];
      }),
    ];
  });
  const csv = toCsv(
    [
      "app_id",
      "app",
      "market",
      "rating_source",
      "download_source",
      "estimated",
      "series",
      "observed_at",
      "from",
      "to",
      "total_ratings",
      "average_rating",
      "net_ratings",
      "downloads",
      "dpr",
      "ratings_per_1000_downloads",
      "status",
      "rating_days",
      "download_days",
    ],
    rows,
  );
  downloadCsv(
    csvFilename("rating-growth", report.own.storeAppId, report.country),
    csv,
  );
}
