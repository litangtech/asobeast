"use client";

import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useQueryStates } from "nuqs";
import { toast } from "sonner";
import {
  addUtcDays,
  APP_STORE_STOREFRONTS,
  type RatingGrowthRange,
  type RatingGrowthWindow,
} from "@asobeast/shared";
import { RunProgress } from "@/components/app-detail/RunProgress";
import { useAuth } from "@/components/auth/use-auth";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import {
  InlineQueryError,
  failedRead,
} from "@/components/layout/InlineQueryError";
import { Card, CardContent } from "@/components/ui/card";
import { queueRatingGrowth } from "@/lib/api/rating-growth";
import {
  appKeys,
  invalidateRatingGrowth,
  ratingGrowthOptions,
} from "@/lib/queries";
import { ratingGrowthParsers } from "@/lib/search-params";
import { useSingleFlight } from "@/lib/single-flight";
import { GrowthCalculator } from "./GrowthCalculator";
import { GrowthCompetitors } from "./GrowthCompetitors";
import { GrowthEvents } from "./GrowthEvents";
import { GrowthOverview } from "./GrowthOverview";
import { GrowthRankings } from "./GrowthRankings";
import { GrowthRivalTrends } from "./GrowthRivalTrends";
import { GrowthSkeleton } from "./GrowthSkeleton";
import { GrowthToolbar } from "./GrowthToolbar";
import { exportRatingGrowth } from "./growth-csv";

const COLLECTION_POLL_MS = 10_000;
const COLLECTION_POLL_LIMIT_MS = 4 * 60_000;
const DEFAULT_MARKET = "cn";

function periodLength(range: RatingGrowthRange) {
  return 1 + (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000;
}

export function GrowthPage({
  appId,
  yesterday,
}: {
  appId: string;
  yesterday: string;
}) {
  const { text } = useUiLanguage();
  const { isOwner } = useAuth();
  const client = useQueryClient();
  const [query, setQuery] = useQueryStates(ratingGrowthParsers);
  const [day, setDay] = useState<string | null>(null);
  const [collectUntil, setCollectUntil] = useState(0);
  const country = APP_STORE_STOREFRONTS.includes(query.country)
    ? query.country
    : DEFAULT_MARKET;
  const custom = query.range === "custom";
  const to = custom ? (query.to ?? yesterday) : yesterday;
  const count = custom ? 30 : Number.parseInt(query.range, 10);
  const from = custom && query.from ? query.from : addUtcDays(to, 1 - count);
  const range = { from, to };
  const days = periodLength(range);
  const valid = days >= 1 && days <= 366 && to <= yesterday;
  const window = Number(query.growthWindow) as RatingGrowthWindow;
  const chartWindow = useDeferredValue(window);
  const rivals =
    query.growthRivals === null
      ? undefined
      : query.growthRivals
          .split(",")
          .filter((id) => id && id !== "none" && id.length <= 64)
          .slice(0, 5);
  const weekly = query.granularity === "week";
  const read = useQuery({
    ...ratingGrowthOptions(appId, {
      ...range,
      country,
      window: chartWindow,
      align: !custom,
      competitorIds: rivals,
    }),
    enabled: valid,
    refetchInterval: () =>
      Date.now() < collectUntil ? COLLECTION_POLL_MS : false,
  });

  const refresh = useMutation({
    mutationFn: () => queueRatingGrowth(appId, country),
    onSuccess: (result) => {
      setCollectUntil(Date.now() + COLLECTION_POLL_LIMIT_MS);
      invalidateRatingGrowth(client, appId);
      void client.invalidateQueries({ queryKey: appKeys.runStatus(appId) });
      if (result.listings > 0) toast.success(text("Rating collection queued"));
      if (result.reports !== "unavailable")
        toast.success(
          text("App Store download sync {0}", [text(result.reports)]),
        );
    },
    onError: (error) => toast.error(error.message),
  });
  const refreshOnce = useSingleFlight(refresh);
  const report = valid ? read.data : undefined;
  const selected =
    report?.competitors
      .filter((app) => app.points.length > 0)
      .map((app) => app.id) ?? [];
  const events = query.growthEvents ? (report?.events ?? []) : [];
  const anchor = report?.own.rolling[7].range.to;

  const selectDates = (dates: RatingGrowthRange) => {
    setDay(null);
    void setQuery({ range: "custom", from: dates.from, to: dates.to });
  };
  const useLatest =
    custom && anchor && anchor < to && report?.own.downloadAsOf
      ? () => selectDates({ from: addUtcDays(anchor, 1 - days), to: anchor })
      : undefined;

  return (
    <div className="page-wide flex min-w-0 flex-col gap-4 [&_[data-slot=card]]:shadow-none">
      <GrowthToolbar
        country={country}
        setCountry={(next) => {
          setDay(null);
          void setQuery({
            country: next,
            growthRivals: null,
            growthKeywords: [],
            growthPage: 1,
          });
        }}
        preset={query.range}
        setPreset={(next) => {
          setDay(null);
          void setQuery({ range: next });
        }}
        range={range}
        setDates={selectDates}
        yesterday={yesterday}
        canRefresh={isOwner}
        busy={refresh.isPending}
        refresh={() => refreshOnce()}
        exportCsv={
          report ? () => exportRatingGrowth(report, weekly) : undefined
        }
        progress={report?.enrolled ? <RunProgress appId={appId} /> : undefined}
      />
      {!valid ? (
        <Card>
          <CardContent>
            <p role="alert">
              <UiText message="Select up to 366 complete days ending before today (UTC)." />
            </p>
          </CardContent>
        </Card>
      ) : failedRead(read) ? (
        <Card>
          <CardContent>
            <InlineQueryError
              message={text("Rating growth could not be loaded")}
              read={read}
            />
          </CardContent>
        </Card>
      ) : !report ? (
        <GrowthSkeleton />
      ) : (
        <GrowthOverview
          report={report}
          metric={query.metric}
          setMetric={(metric) => void setQuery({ metric })}
          window={window}
          setWindow={(value) =>
            void setQuery({ growthWindow: String(value) as "7" | "30" | "90" })
          }
          weekly={weekly}
          setWeekly={(value) =>
            void setQuery({ granularity: value ? "week" : "day" })
          }
          events={events}
          onEvent={setDay}
          onUseLatest={useLatest}
        />
      )}
      {valid && (
        <GrowthRankings
          appId={appId}
          country={country}
          range={range}
          events={events}
          selected={query.growthKeywords}
          setSelected={(keywords) =>
            void setQuery({ growthKeywords: keywords })
          }
        />
      )}
      {report && (
        <>
          <GrowthCompetitors
            report={report}
            owner={isOwner}
            selected={selected}
            onSelection={(ids) =>
              void setQuery({ growthRivals: ids.join(",") || "none" })
            }
          />
          <GrowthRivalTrends
            report={report}
            weekly={weekly}
            events={events}
            onEvent={setDay}
          />
          <GrowthCalculator
            key={country}
            own={report.own}
            competitors={report.competitors}
          />
          <GrowthEvents
            key={country}
            report={report}
            owner={isOwner}
            yesterday={yesterday}
            eventType={query.eventType}
            setEventType={(type) => void setQuery({ eventType: type })}
            eventDay={day}
            setEventDay={setDay}
            showMarkers={query.growthEvents}
            onShowMarkers={(value) => void setQuery({ growthEvents: value })}
          />
        </>
      )}
    </div>
  );
}
