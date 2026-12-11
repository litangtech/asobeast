"use client";

import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { Suspense, useDeferredValue } from "react";
import Link from "next/link";
import {
  isStorefront,
  type AppDetail,
  type CategoryRankSeriesItem,
} from "@asobeast/shared";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useQueryState } from "nuqs";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RangePicker } from "@/components/rankings/RangePicker";
import { MarketPills } from "@/components/layout/MarketPills";
import { queryMarket } from "@/lib/market";
import { uiCountry } from "@/lib/ui-formats";
import {
  categoryRanksOptions,
  marketCategoryRanksOptions,
} from "@/lib/queries";
import { presetToRange, RANGE_PRESETS, type RangePreset } from "@/lib/ranges";
import {
  categoryMarketParser,
  marketParser,
  rangeParser,
} from "@/lib/search-params";
import { MAX_SERIES } from "@/components/charts/pivot";
import {
  categoryChartLabel,
  categoryRankLabel,
  headlineChartHref,
  headlineSeries,
} from "./category-headline";
import { ChartNotice, ChartSkeleton } from "@/components/charts/ChartStates";
import { CHART_HEIGHT } from "@/components/charts/theme";
import {
  failedRead,
  InlineQueryError,
} from "@/components/layout/InlineQueryError";
import { AllMarketsCategoryTrend } from "./AllMarketsCategoryTrend";
import { CategoryTrendChart } from "./CategoryTrendChart";

function HeaderStat({
  series,
  detail,
  country,
}: {
  series: CategoryRankSeriesItem[];
  detail: AppDetail;
  country: string;
}) {
  const { text } = useUiLanguage();
  const price =
    country === detail.country
      ? (detail.latestSnapshot?.price ?? null)
      : Number(series.some((item) => item.collection === "paid"));
  const headline = headlineSeries(series, price);
  if (!headline) return null;
  const href = headlineChartHref(headline, { store: detail.store, country });

  return (
    <p className="text-sm">
      <Link
        href={href}
        className="underline decoration-primary underline-offset-4 hover:decoration-2"
      >
        <span>{categoryChartLabel(headline, detail.store, text)}</span>
        <span aria-hidden> · </span>
        <span className="numeric font-mono font-semibold">
          {categoryRankLabel(headline, text)}
        </span>
      </Link>
    </p>
  );
}

function CategoryRankBody({
  detail,
  country,
  range,
}: {
  detail: AppDetail;
  country: string;
  range: RangePreset;
}) {
  const { text: uiLabel } = useUiLanguage();
  const { data } = useSuspenseQuery(
    categoryRanksOptions(
      detail.id,
      presetToRange(range),
      queryMarket(country, detail.country),
    ),
  );

  if (data.series.length === 0) {
    return (
      <ChartNotice
        height={CHART_HEIGHT.tall}
        title={uiLabel("No category captures yet")}
        body={uiLabel("Chart positions are captured by the daily pipeline.")}
      />
    );
  }

  const series = data.series.slice(0, MAX_SERIES).map((ranks) => ({
    key: `${ranks.collection}_${ranks.genre}`,
    label: categoryChartLabel(ranks, detail.store, uiLabel),
    ranks,
  }));

  return (
    <div className="flex flex-col gap-4">
      <HeaderStat series={data.series} detail={detail} country={country} />
      <CategoryTrendChart series={series} />
    </div>
  );
}

export function CategoryRankCard({ detail }: { detail: AppDetail }) {
  const { language, text } = useUiLanguage();
  const [range, setRange] = useQueryState("categoryRange", rangeParser);
  const [overviewMarket] = useQueryState("market", marketParser);
  const [chartMarket, setChartMarket] = useQueryState(
    "categoryMarket",
    categoryMarketParser,
  );
  const requested = chartMarket || overviewMarket;
  const country = isStorefront(detail.store, requested)
    ? requested
    : detail.country;
  const marketsRead = useQuery({
    ...marketCategoryRanksOptions(detail.id),
    enabled: !detail.isCompetitor,
  });

  const markets = marketsRead.data?.markets;
  const showAll =
    chartMarket === "all" &&
    !detail.isCompetitor &&
    (markets === undefined || markets.length > 1);
  const shownMarket = useDeferredValue(showAll ? "all" : country);
  const shownRange = useDeferredValue(range);

  return (
    <Card>
      <CardHeader>
        <CardDescription>
          {text("Category ranks · {0}", [
            shownMarket === "all"
              ? text("All regions")
              : uiCountry(language, shownMarket),
          ])}
        </CardDescription>
        <CardTitle>
          <UiText message="Top charts position" />
        </CardTitle>
        <CardAction>
          <RangePicker
            presets={RANGE_PRESETS}
            value={range}
            onChange={setRange}
          />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {markets && markets.length > 1 ? (
          <MarketPills
            ariaLabel={text("Category chart market")}
            markets={markets}
            value={showAll ? null : country}
            allLabel={text("All regions")}
            onChange={(next) => {
              void setChartMarket(
                next === (overviewMarket || detail.country)
                  ? null
                  : (next ?? "all"),
              );
            }}
          />
        ) : null}
        <Suspense fallback={<ChartSkeleton height={CHART_HEIGHT.tall} />}>
          {shownMarket === "all" ? (
            markets ? (
              <AllMarketsCategoryTrend
                detail={detail}
                markets={markets}
                range={shownRange}
              />
            ) : failedRead(marketsRead) ? (
              <InlineQueryError
                message={text("Category ranks could not be loaded.")}
                read={marketsRead}
              />
            ) : (
              <ChartSkeleton height={CHART_HEIGHT.tall} />
            )
          ) : (
            <CategoryRankBody
              detail={detail}
              country={shownMarket}
              range={shownRange}
            />
          )}
        </Suspense>
      </CardContent>
    </Card>
  );
}
