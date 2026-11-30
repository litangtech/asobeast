import type { RatingGrowthApp, RatingGrowthMetric } from "@asobeast/shared";
import { ArrowDown, ArrowUp } from "lucide-react";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { UiDate } from "@/components/language/UiFormat";
import { cn } from "@/lib/utils";
import {
  GROWTH_METRIC_LABELS,
  growthDelta,
  growthStatus,
  growthValue,
} from "./growth-format";

const TILES = ["dpr", "netRatings", "downloads", "averageRating"] as const;

export function GrowthMetrics({
  app,
  metric,
  onChange,
}: {
  app: RatingGrowthApp;
  metric: RatingGrowthMetric;
  onChange: (metric: RatingGrowthMetric) => void;
}) {
  const { text } = useUiLanguage();
  return (
    <div className="@container/growth-metrics">
      <div
        role="group"
        aria-label={text("Rating growth metrics")}
        className="grid grid-cols-2 gap-px border-b bg-border @3xl/growth-metrics:grid-cols-4"
      >
        {TILES.map((key) => {
          const value = app.current[key];
          const delta = growthDelta(value, app.previous[key], key);
          const active =
            metric === key ||
            (metric === "ratingCount" && key === "netRatings");
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(key)}
              className={cn(
                "flex min-w-0 flex-col gap-1 border-b-2 border-transparent bg-card px-4 py-3 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                active && "border-b-[color:var(--chart-owned)]",
              )}
            >
              <span className="text-caption text-muted-foreground">
                <UiText message={GROWTH_METRIC_LABELS[key]} />
              </span>
              <span className="flex flex-wrap items-center gap-x-2">
                <span className="numeric text-display">
                  {growthValue(key, value)}
                </span>
                {delta !== null ? (
                  <GrowthDelta delta={delta} metric={key} />
                ) : null}
              </span>
              <span className="text-caption text-muted-foreground">
                {value === null ? (
                  <UiText
                    message={
                      key === "dpr"
                        ? growthStatus(app.current)
                        : "Incomplete data"
                    }
                  />
                ) : (
                  <>
                    <UiDate value={app.current.range.from} />{" "}
                    <span aria-hidden>–</span>{" "}
                    <UiDate value={app.current.range.to} />
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GrowthDelta({
  delta,
  metric,
}: {
  delta: number;
  metric: RatingGrowthMetric;
}) {
  const improved = metric === "dpr" ? delta < 0 : delta > 0;
  const Arrow = delta < 0 ? ArrowDown : ArrowUp;
  const magnitude = `${Math.abs(delta).toFixed(metric === "averageRating" ? 2 : 1)}${metric === "averageRating" ? " ★" : "%"}`;
  return (
    <span
      className={cn(
        "numeric inline-flex items-center gap-1 text-caption",
        delta === 0
          ? "text-muted-foreground"
          : improved
            ? "text-signal-up"
            : "text-signal-down",
      )}
    >
      {delta !== 0 && <Arrow className="size-3" aria-hidden />}
      <span className="sr-only">
        <UiText
          message={
            delta < 0
              ? "Down from the prior period"
              : delta > 0
                ? "Up from the prior period"
                : "Unchanged from the prior period"
          }
        />
      </span>
      <span>{magnitude}</span>
    </span>
  );
}
