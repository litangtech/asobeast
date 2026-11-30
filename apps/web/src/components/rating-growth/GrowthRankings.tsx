"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { RatingGrowthEvent, RatingGrowthRange } from "@asobeast/shared";
import { RankingChart } from "@/components/charts/RankingChart";
import {
  ChartNotice,
  ChartSkeleton,
  MIN_TREND_POINTS,
} from "@/components/charts/ChartStates";
import { buildRankingChart } from "@/components/charts/pivot";
import { RATING_GROWTH_CHART_HEIGHT } from "@/components/charts/theme";
import {
  InlineQueryError,
  failedRead,
} from "@/components/layout/InlineQueryError";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { KeywordPicker } from "@/components/rankings/KeywordPicker";
import { selectionForMarket } from "@/components/rankings/selection";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { keywordsOptions, rankingsOptions } from "@/lib/queries";
import { GrowthCorrelation } from "./GrowthCorrelation";
import { growthAnnotations } from "./growth-events";

export function GrowthRankings({
  appId,
  country,
  range,
  events,
  selected,
  setSelected,
}: {
  appId: string;
  country: string;
  range: RatingGrowthRange;
  events: RatingGrowthEvent[];
  selected: string[];
  setSelected: (selection: string[]) => void;
}) {
  const { text } = useUiLanguage();
  const keywords = useQuery(keywordsOptions(appId));
  const marketKeywords =
    keywords.data?.filter((item) => item.country === country && item.active) ??
    [];
  const ids = selectionForMarket(marketKeywords, selected).slice(0, 5);
  const rankings = useQuery({
    ...rankingsOptions(appId, { ...range, keywordIds: ids }),
    enabled: ids.length > 0,
  });
  const chart =
    rankings.data && buildRankingChart(rankings.data.series, range.to);
  const failure = failedRead(keywords)
    ? keywords
    : failedRead(rankings)
      ? rankings
      : null;
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle asChild>
          <h3>
            <UiText message="Keyword positions" />
          </h3>
        </CardTitle>
        {ids.length > 0 && (
          <KeywordPicker
            tracked={marketKeywords}
            value={ids}
            onChange={(next) => {
              if (next.length <= 5) setSelected(next);
            }}
          />
        )}
      </CardHeader>
      <CardContent>
        {failure ? (
          <InlineQueryError
            message={text("Keyword positions could not be loaded")}
            read={failure}
          />
        ) : keywords.isPending || (ids.length > 0 && rankings.isPending) ? (
          <ChartSkeleton height={RATING_GROWTH_CHART_HEIGHT} />
        ) : ids.length === 0 ? (
          <ChartNotice
            height={RATING_GROWTH_CHART_HEIGHT}
            framed={false}
            title={text("No tracked keywords in this market")}
            action={
              <Button asChild size="sm" variant="outline">
                <Link href={`/apps/${appId}/keywords?country=${country}`}>
                  <UiText message="Open keywords" />
                </Link>
              </Button>
            }
          />
        ) : !chart || chart.checkedDays < MIN_TREND_POINTS ? (
          <ChartNotice
            height={RATING_GROWTH_CHART_HEIGHT}
            framed={false}
            title={text("Not enough ranking history")}
          />
        ) : (
          <RankingChart
            data={chart}
            annotations={growthAnnotations(events, range)}
          />
        )}
      </CardContent>
      {marketKeywords.length > 0 && (
        <CardContent>
          <GrowthCorrelation
            appId={appId}
            country={country}
            range={range}
            keywords={marketKeywords}
          />
        </CardContent>
      )}
    </Card>
  );
}
