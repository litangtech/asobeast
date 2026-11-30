"use client";

import type {
  RatingGrowthEvent,
  RatingGrowthMetric,
  RatingGrowthReport,
  RatingGrowthWindow,
} from "@asobeast/shared";
import Link from "next/link";
import { UiDate } from "@/components/language/UiFormat";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GrowthChart } from "./GrowthChart";
import { GrowthMetrics } from "./GrowthMetrics";
import {
  GROWTH_METRIC_LABELS,
  growthStatus,
  growthValue,
} from "./growth-format";

export function GrowthOverview({
  report,
  metric,
  setMetric,
  window,
  setWindow,
  weekly,
  setWeekly,
  events,
  onEvent,
  onUseLatest,
}: {
  report: RatingGrowthReport;
  metric: RatingGrowthMetric;
  setMetric: (metric: RatingGrowthMetric) => void;
  window: RatingGrowthWindow;
  setWindow: (window: RatingGrowthWindow) => void;
  weekly: boolean;
  setWeekly: (weekly: boolean) => void;
  events: RatingGrowthEvent[];
  onEvent: (day: string) => void;
  onUseLatest?: () => void;
}) {
  const { text } = useUiLanguage();
  const { own } = report;
  const selected = report.competitors.filter((app) => app.points.length > 0);
  const shifted = own.current.range.to !== report.requestedRange.to;
  return (
    <section
      className="min-w-0 space-y-2"
      aria-label={text("Rating growth overview")}
    >
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
        <span>
          <UiText message="Ratings through" /> <UiDate value={own.ratingAsOf} />
        </span>
        <span>
          <UiText message="Downloads through" />{" "}
          <UiDate value={own.downloadAsOf} />
        </span>
        {shifted && (
          <span>
            <UiText message="Effective period" />{" "}
            <UiDate value={own.current.range.from} /> –{" "}
            <UiDate value={own.current.range.to} />
          </span>
        )}
      </div>
      <Card className="pt-0">
        <GrowthMetrics app={own} metric={metric} onChange={setMetric} />
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle asChild>
            <h3>
              <UiText message={GROWTH_METRIC_LABELS[metric]} />
            </h3>
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            {(metric === "netRatings" || metric === "ratingCount") && (
              <Control
                label="Rating measure"
                options={["netRatings", "ratingCount"] as const}
                value={metric}
                change={setMetric}
                name={(item) => GROWTH_METRIC_LABELS[item]}
              />
            )}
            {metric === "dpr" ? (
              <Control
                label="Rolling DPR window"
                options={[7, 30, 90] as const}
                value={window}
                change={setWindow}
                name={(days) => text("{0} days", [days])}
              />
            ) : (
              <Control
                label="Time grouping"
                options={["Day", "Week"] as const}
                value={weekly ? "Week" : "Day"}
                change={(value) => setWeekly(value === "Week")}
                name={(value) => value}
              />
            )}
          </div>
        </CardHeader>
        <CardContent>
          <GrowthChart
            own={own}
            rivals={
              metric === "dpr"
                ? selected.filter((app) =>
                    app.points.some((point) => point.rolling.dpr !== null),
                  )
                : undefined
            }
            metric={metric}
            weekly={weekly}
            events={events}
            onEvent={onEvent}
          />
        </CardContent>
        <CardContent className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-3 text-caption text-muted-foreground">
          {([7, 30, 90] as const).map((days) => (
            <span key={days} title={text(growthStatus(own.rolling[days]))}>
              <UiText message="{0}-day DPR" values={[days]} />{" "}
              <span className="numeric font-medium text-foreground">
                {growthValue("dpr", own.rolling[days].dpr)}
              </span>
            </span>
          ))}
          <span>
            <UiText message="Total ratings" />{" "}
            <span className="numeric font-medium text-foreground">
              {growthValue("ratingCount", own.latestRatingCount)}
            </span>
          </span>
          <span>
            <UiText
              message="{0} download days · {1} rating days"
              values={[own.current.downloadDays, own.current.ratingDays]}
            />
          </span>
          {own.current.lowSample && (
            <span className="text-warning">
              <UiText message="Small rating sample" />
            </span>
          )}
          {own.current.zeroDownloads && (
            <span>
              <UiText message="Zero reported downloads" />
            </span>
          )}
          {onUseLatest && (
            <Button size="sm" variant="ghost" onClick={onUseLatest}>
              <UiText message="Use latest common day" />
            </Button>
          )}
          {report.downloads === null && (
            <Button asChild size="sm" variant="ghost">
              <Link href="/integrations">
                <UiText message="Connect App Store Connect" />
              </Link>
            </Button>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function Control<T extends string | number>({
  label,
  options,
  value,
  change,
  name,
}: {
  label: string;
  options: ReadonlyArray<T>;
  value: T;
  change: (value: T) => void;
  name: (value: T) => string;
}) {
  const { text } = useUiLanguage();
  return (
    <div
      className="inline-flex rounded-md border bg-muted p-0.5"
      role="group"
      aria-label={text(label)}
    >
      {options.map((item) => (
        <Button
          key={item}
          type="button"
          variant={value === item ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={value === item}
          onClick={() => change(item)}
        >
          <UiText message={name(item)} />
        </Button>
      ))}
    </div>
  );
}
