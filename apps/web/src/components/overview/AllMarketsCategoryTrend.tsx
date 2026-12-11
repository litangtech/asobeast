"use client";

import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import type { AppDetail, MarketCategoryRank } from "@asobeast/shared";
import { ChartNotice, ChartSkeleton } from "@/components/charts/ChartStates";
import { CHART_HEIGHT } from "@/components/charts/theme";
import { useUiLanguage } from "@/components/language/UiLanguage";
import {
  failedRead,
  InlineQueryError,
} from "@/components/layout/InlineQueryError";
import { Tabs, TabsList, TabsOption } from "@/components/ui/tabs";
import { queryMarket } from "@/lib/market";
import { categoryRanksOptions } from "@/lib/queries";
import { presetToRange, type RangePreset } from "@/lib/ranges";
import { uiCountry } from "@/lib/ui-formats";
import {
  CategoryTrendChart,
  type CategoryTrendSeries,
} from "./CategoryTrendChart";

export function AllMarketsCategoryTrend({
  detail,
  markets,
  range,
}: {
  detail: AppDetail;
  markets: MarketCategoryRank[];
  range: RangePreset;
}) {
  const { language, text } = useUiLanguage();
  const [view, setView] = useState<"primary" | "grossing">("primary");
  const chartMarkets = markets.flatMap(({ country, chart }) =>
    chart ? [{ country, chart }] : [],
  );
  const params = presetToRange(range);
  const reads = useQueries({
    queries: chartMarkets.map(({ country }) =>
      categoryRanksOptions(
        detail.id,
        params,
        queryMarket(country, detail.country),
      ),
    ),
  });

  if (reads.some((read) => read.isPending && !failedRead(read))) {
    return <ChartSkeleton height={CHART_HEIGHT.tall} />;
  }

  const series: CategoryTrendSeries[] = [];
  const failures: {
    country: string;
    label: string;
    read: (typeof reads)[number];
  }[] = [];
  let hasGrossing = false;

  chartMarkets.forEach(({ country, chart }, index) => {
    const read = reads[index];
    if (!read) return;
    const label = uiCountry(language, country);
    if (failedRead(read)) failures.push({ country, label, read });

    const category = read.data?.series.filter(
      ({ genre }) => genre === chart.genre,
    );
    const grossing = category?.find(
      ({ collection }) => collection === "grossing",
    );
    if (grossing) hasGrossing = true;
    const ranks =
      view === "grossing"
        ? grossing
        : category?.find(({ collection }) => collection === chart.collection);
    if (ranks) series.push({ key: country, label, ranks });
  });

  return (
    <>
      {hasGrossing || view === "grossing" ? (
        <Tabs
          value={view}
          onValueChange={(next) =>
            setView(next === "grossing" ? "grossing" : "primary")
          }
        >
          <TabsList aria-label={text("Chart type")} className="print:hidden">
            <TabsOption value="primary">
              {text("Primary category chart")}
            </TabsOption>
            <TabsOption value="grossing">{text("Grossing chart")}</TabsOption>
          </TabsList>
        </Tabs>
      ) : null}
      {failures.map(({ country, label, read }) => (
        <InlineQueryError
          key={country}
          message={text("Category ranks could not be loaded for {0}.", [label])}
          read={read}
        />
      ))}
      {series.length ? (
        <CategoryTrendChart series={series} />
      ) : failures.length === 0 ? (
        <ChartNotice
          height={CHART_HEIGHT.tall}
          title={text("No category captures yet")}
          body={text("Chart positions are captured by the daily pipeline.")}
        />
      ) : null}
    </>
  );
}
