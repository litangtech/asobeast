"use client";

import type { RatingGrowthEvent, RatingGrowthReport } from "@asobeast/shared";
import { ChartNotice } from "@/components/charts/ChartStates";
import { RATING_GROWTH_CHART_HEIGHT } from "@/components/charts/theme";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { AppIcon } from "@/components/AppIcon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatNumber } from "@/lib/format";
import { GrowthChart } from "./GrowthChart";
import { growthValue } from "./growth-format";

export function GrowthRivalTrends({
  report,
  weekly,
  events,
  onEvent,
}: {
  report: RatingGrowthReport;
  weekly: boolean;
  events: RatingGrowthEvent[];
  onEvent: (day: string) => void;
}) {
  const { text } = useUiLanguage();
  const { own, competitors } = report;
  const chosen = competitors.filter((app) => app.points.length > 0);
  const ranking = [own, ...competitors]
    .filter(
      ({ current }) =>
        current.netRatings !== null &&
        current.status !== "anomaly" &&
        current.status !== "reset",
    )
    .sort((a, b) => (b.current.netRatings ?? 0) - (a.current.netRatings ?? 0));
  const dprRanking = [own, ...competitors]
    .filter(
      ({ current }) =>
        current.dpr !== null && !current.lowSample && !current.zeroDownloads,
    )
    .sort((a, b) => (a.current.dpr ?? Infinity) - (b.current.dpr ?? Infinity));
  const showDpr = dprRanking.some((app) => !app.isOwn);
  const entries = showDpr ? dprRanking : ranking;
  const largest = Math.max(
    1,
    ...entries.map((app) =>
      Math.abs((showDpr ? app.current.dpr : app.current.netRatings) ?? 0),
    ),
  );

  return (
    <div className="grid gap-4 @container/growth-rivals">
      <div className="grid gap-4 @4xl/growth-rivals:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle asChild>
              <h3>
                <UiText message="Competitor rating trends" />
              </h3>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {chosen.length ? (
              <GrowthChart
                own={own}
                rivals={chosen}
                metric="netRatings"
                weekly={weekly}
                events={events}
                onEvent={onEvent}
              />
            ) : (
              <ChartNotice
                height={RATING_GROWTH_CHART_HEIGHT}
                framed={false}
                title={text("Select competitors to compare")}
              />
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle asChild>
              <h3>
                <UiText
                  message={showDpr ? "DPR ranking" : "Net new ratings ranking"}
                />
              </h3>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {entries.length === 0 && (
              <p className="text-muted-foreground">
                <UiText message="No comparable rating history" />
              </p>
            )}
            <ol className="divide-y">
              {entries.map((app) => {
                const value =
                  (showDpr ? app.current.dpr : app.current.netRatings) ?? 0;
                return (
                  <li
                    key={app.id}
                    className="relative flex min-h-9 items-center gap-2 px-2"
                  >
                    <div
                      aria-hidden
                      className="absolute inset-y-1 left-0 rounded-sm"
                      style={{
                        width: `${(Math.abs(value) / largest) * 60}%`,
                        backgroundColor: "var(--primary-subtle)",
                      }}
                    />
                    <div className="relative flex min-w-0 flex-1 items-center gap-2">
                      <AppIcon src={app.iconUrl} name={app.name} size={16} />
                      <span className="truncate font-medium">{app.name}</span>
                      {app.isOwn && (
                        <span className="text-caption text-muted-foreground">
                          <UiText message="Yours" />
                        </span>
                      )}
                    </div>
                    <span className="relative numeric text-right">
                      {showDpr
                        ? growthValue("dpr", value)
                        : formatNumber(value)}
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="text-caption text-muted-foreground">
              <UiText
                message={
                  showDpr
                    ? "DPR ranking excludes incomplete data, small samples and zero downloads."
                    : "Competitor download estimates are not connected."
                }
              />
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
