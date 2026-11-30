"use client";

import type {
  RatingGrowthApp,
  RatingGrowthEvent,
  RatingGrowthMeasurement,
  RatingGrowthMetric,
} from "@asobeast/shared";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import type { ChartConfig } from "@/components/ui/chart";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { ChartNotice, trendState } from "@/components/charts/ChartStates";
import { SeriesTooltip } from "@/components/charts/SeriesTooltip";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { UiDate } from "@/components/language/UiFormat";
import { uiDate } from "@/lib/ui-formats";
import {
  CHART_MARGIN,
  GRID_PROPS,
  GROWTH_EVENT_MARKER_PROPS,
  LINE_PROPS,
  RATING_GROWTH_CHART_HEIGHT,
  ownedSeriesColor,
  seriesDash,
  SIGNED_COUNT_AXIS,
  TIME_AXIS_PROPS,
  VALUE_AXIS_PROPS,
  ZERO_LINE_PROPS,
} from "@/components/charts/theme";
import {
  GROWTH_METRIC_LABELS,
  growthStatus,
  growthValue,
} from "./growth-format";
import { growthAnnotations } from "./growth-events";

type ChartApp = RatingGrowthApp & { index: number };

function dataOf(apps: ChartApp[], weekly: boolean, metric: RatingGrowthMetric) {
  const rows = new Map<
    string,
    { date: string; values: Record<string, RatingGrowthMeasurement | null> }
  >();
  for (const app of apps) {
    for (const point of app.points) {
      if (weekly && metric !== "dpr" && point.weekly === null) continue;
      const row = rows.get(point.date) ?? { date: point.date, values: {} };
      row.values[app.id] =
        metric === "dpr" ? point.rolling : weekly ? point.weekly : point.daily;
      rows.set(point.date, row);
    }
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function GrowthChart({
  own,
  rivals = [],
  metric,
  weekly,
  events,
  onEvent,
}: {
  own: RatingGrowthApp;
  rivals?: RatingGrowthApp[];
  metric: RatingGrowthMetric;
  weekly: boolean;
  events: RatingGrowthEvent[];
  onEvent: (day: string) => void;
}) {
  const { text, language } = useUiLanguage();
  const apps = [
    { ...own, index: 0 },
    ...rivals.map((app, i) => ({ ...app, index: i + 1 })),
  ];
  const rows = dataOf(apps, weekly, metric);
  const state = trendState(
    rows.filter(({ values }) =>
      apps.some((app) => values[app.id]?.[metric] != null),
    ).length,
  );
  if (state !== "ready") {
    return (
      <ChartNotice
        height={RATING_GROWTH_CHART_HEIGHT}
        framed={false}
        title={text(
          state === "empty" ? "No data in this period" : "Not enough history",
        )}
        body={text(
          metric === "dpr" && own.current.dpr === null
            ? growthStatus(own.current)
            : "A trend needs four measured points.",
        )}
      />
    );
  }

  const rowsByDate = new Map(rows.map((row) => [row.date, row]));
  const signed = metric === "netRatings";
  const bar = signed && apps.length === 1;
  const signedValues = signed
    ? rows.flatMap(({ values }) =>
        Object.values(values).map((value) => value?.netRatings ?? 0),
      )
    : [];
  const integer =
    metric === "netRatings" ||
    metric === "ratingCount" ||
    metric === "downloads";
  const config: ChartConfig = Object.fromEntries(
    apps.map((app) => [
      app.id,
      { label: app.name, color: ownedSeriesColor(app.index) },
    ]),
  );
  const first = rows[0].date;
  const last = rows[rows.length - 1].date;
  const markers = growthAnnotations(events, { from: first, to: last });
  const visibleMarkers = new Map<string, string>();
  for (const marker of markers) {
    const point = rows.find((row) => row.date >= marker.date);
    if (point && !visibleMarkers.has(point.date))
      visibleMarkers.set(point.date, marker.date);
  }

  return (
    <div className="min-w-0 space-y-3">
      {apps.length > 1 && (
        <div className="flex flex-wrap justify-end gap-3 text-caption text-muted-foreground">
          {apps.map((app) => (
            <span key={app.id} className="inline-flex items-center gap-1.5">
              <svg aria-hidden width="18" height="8">
                <line
                  x2="18"
                  y1="4"
                  y2="4"
                  stroke={ownedSeriesColor(app.index)}
                  strokeWidth="2"
                  strokeDasharray={seriesDash(app.index)}
                />
              </svg>
              <span>{app.name}</span>
            </span>
          ))}
        </div>
      )}
      <ChartContainer
        config={config}
        className={`${RATING_GROWTH_CHART_HEIGHT} w-full`}
        role="region"
        aria-label={text(GROWTH_METRIC_LABELS[metric])}
      >
        <ComposedChart accessibilityLayer data={rows} margin={CHART_MARGIN}>
          <CartesianGrid {...GRID_PROPS} />
          <XAxis {...TIME_AXIS_PROPS} />
          <YAxis
            {...(integer ? SIGNED_COUNT_AXIS : VALUE_AXIS_PROPS)}
            domain={
              metric === "averageRating"
                ? [0, 5]
                : signed
                  ? [Math.min(0, ...signedValues), Math.max(1, ...signedValues)]
                  : [0, "auto"]
            }
          />
          {signed ? <ReferenceLine y={0} {...ZERO_LINE_PROPS} /> : null}
          {Array.from(visibleMarkers, ([x, eventDate]) => (
            <ReferenceLine
              key={x}
              x={x}
              {...GROWTH_EVENT_MARKER_PROPS}
              onClick={() => onEvent(eventDate)}
            />
          ))}
          <ChartTooltip
            filterNull={false}
            content={({ active, label }) => {
              const date = String(label);
              const point = rowsByDate.get(date);
              if (!active || !point) return null;
              const related = events.filter(
                (event) =>
                  event.start <= date && (event.end ?? event.start) >= date,
              );
              const firstMeasure = point.values[own.id];
              return (
                <SeriesTooltip
                  title={uiDate(language, date, "date")}
                  items={apps.map((app) => {
                    const measure = point.values[app.id];
                    return {
                      key: app.id,
                      index: app.index,
                      color: ownedSeriesColor(app.index),
                      label: app.name,
                      value:
                        measure?.[metric] != null
                          ? growthValue(metric, measure[metric])
                          : text(
                              measure
                                ? growthStatus(measure)
                                : "Incomplete data",
                            ),
                      sortBy: app.index,
                    };
                  })}
                  footer={
                    firstMeasure &&
                    (metric === "dpr" ||
                      metric === "downloads" ||
                      weekly ||
                      related.length > 0) ? (
                      <div className="grid gap-1 border-t pt-1 text-muted-foreground">
                        <span>
                          <UiDate value={firstMeasure.range.from} /> –{" "}
                          <UiDate value={firstMeasure.range.to} />
                        </span>
                        {metric === "dpr" && (
                          <span>
                            <UiText
                              message="{0} downloads · {1} net ratings"
                              values={[
                                growthValue(
                                  "downloads",
                                  firstMeasure.downloads,
                                ),
                                growthValue(
                                  "netRatings",
                                  firstMeasure.netRatings,
                                ),
                              ]}
                            />
                          </span>
                        )}
                        <span>
                          <UiText
                            message={
                              metric === "downloads" || metric === "dpr"
                                ? "App Store Connect and App Store snapshots"
                                : "App Store snapshots"
                            }
                          />
                        </span>
                        {firstMeasure.status !== "valid" &&
                          metric === "dpr" && (
                            <span>
                              <UiText message={growthStatus(firstMeasure)} />
                            </span>
                          )}
                        {related.map((event) => (
                          <span key={event.id}>{event.title}</span>
                        ))}
                      </div>
                    ) : null
                  }
                />
              );
            }}
          />
          {bar ? (
            <Bar
              dataKey={(row: (typeof rows)[number]) =>
                row.values[own.id]?.netRatings ?? null
              }
              name={own.name}
              maxBarSize={14}
              isAnimationActive={false}
            >
              {rows.map((row) => (
                <Cell
                  key={row.date}
                  fill={
                    (row.values[own.id]?.netRatings ?? 0) < 0
                      ? "var(--signal-down)"
                      : ownedSeriesColor(0)
                  }
                />
              ))}
            </Bar>
          ) : (
            apps.map((app) => (
              <Line
                {...LINE_PROPS}
                key={app.id}
                name={app.name}
                dataKey={(row: (typeof rows)[number]) =>
                  row.values[app.id]?.[metric] ?? null
                }
                stroke={ownedSeriesColor(app.index)}
                strokeDasharray={seriesDash(app.index)}
                type={integer ? "stepAfter" : "monotone"}
                isAnimationActive={false}
                connectNulls={false}
              />
            ))
          )}
        </ComposedChart>
      </ChartContainer>
    </div>
  );
}
