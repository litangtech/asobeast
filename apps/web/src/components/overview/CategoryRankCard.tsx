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
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartTooltip,
} from "@/components/ui/chart";
import { SeriesLegend } from "@/components/charts/SeriesLegend";
import { SeriesTooltip } from "@/components/charts/SeriesTooltip";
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
import { formatCategoryPosition, formatDayMonth } from "@/lib/format";
import {
  categoryRanksOptions,
  marketCategoryRanksOptions,
} from "@/lib/queries";
import { presetToRange, RANGE_PRESETS, type RangePreset } from "@/lib/ranges";
import { countryParser, marketParser, rangeParser } from "@/lib/search-params";
import { MAX_SERIES } from "@/components/charts/pivot";
import {
  categoryChartLabel,
  categoryRankLabel,
  chartDepthOf,
  headlineChartHref,
  headlineSeries,
} from "./category-headline";
import { ChartNotice, ChartSkeleton } from "@/components/charts/ChartStates";
import {
  CHART_HEIGHT,
  CHART_MARGIN,
  GRID_PROPS,
  LINE_PROPS,
  seriesColor,
  seriesDash,
  TIME_AXIS_PROPS,
  VALUE_AXIS_PROPS,
} from "@/components/charts/theme";

const Y_TICKS = [1, 25, 50, 100, 150, 200, 300, 400, 500];

const ticksTo = (depth: number) => Y_TICKS.filter((tick) => tick <= depth);

interface CategoryChartData {
  rows: Array<Record<string, string | number | null>>;
  config: ChartConfig;
  seriesLabels: Record<string, string>;
  observationDepths: Map<string, number>;
  keys: string[];
  totalSeries: number;
  depth: number;
}

function seriesKey(item: CategoryRankSeriesItem): string {
  return `${item.collection}_${item.genre}`;
}

function buildCategoryChart(
  all: CategoryRankSeriesItem[],
  store: AppDetail["store"],
  text: ReturnType<typeof useUiLanguage>["text"],
): CategoryChartData {
  const series = all.slice(0, MAX_SERIES);
  const dates = new Set<string>();
  for (const item of series) {
    for (const point of item.points) dates.add(point.date);
  }
  const sortedDates = [...dates].sort();

  const config: ChartConfig = {};
  const seriesLabels: Record<string, string> = {};
  series.forEach((item, index) => {
    const label = categoryChartLabel(item, store, text);
    config[seriesKey(item)] = { label, color: seriesColor(index) };
    seriesLabels[seriesKey(item)] = label;
  });

  const observationDepths = new Map<string, number>();
  const rows = sortedDates.map((date) => {
    const row: Record<string, string | number | null> = { date };
    for (const item of series) {
      const point = item.points.find((candidate) => candidate.date === date);
      const key = seriesKey(item);
      row[key] = point?.position ?? null;
      if (point)
        observationDepths.set(
          `${date}:${key}`,
          point.depth ?? chartDepthOf([item]),
        );
    }
    return row;
  });

  return {
    rows,
    config,
    seriesLabels,
    observationDepths,
    keys: series.map(seriesKey),
    totalSeries: all.length,
    depth: chartDepthOf(series),
  };
}

function CategoryTooltip({
  active,
  label,
  data,
}: {
  active?: boolean;
  label?: string | number;
  data: CategoryChartData;
}) {
  if (!active || label === undefined) return null;
  const row = data.rows.find((candidate) => candidate.date === label);
  if (!row) return null;

  const items = data.keys.map((key, index) => {
    const value = row[key];
    const position = typeof value === "number" ? value : null;
    const depth = data.observationDepths.get(`${String(label)}:${key}`);
    return {
      key,
      index,
      color: data.config[key]?.color,
      label: data.config[key]?.label ?? key,
      value:
        depth === undefined ? "—" : formatCategoryPosition(position, depth),
      sortBy: position ?? Infinity,
    };
  });

  return <SeriesTooltip title={formatDayMonth(String(label))} items={items} />;
}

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

  const chart = buildCategoryChart(data.series, detail.store, uiLabel);

  return (
    <div className="flex flex-col gap-4">
      <HeaderStat series={data.series} detail={detail} country={country} />
      <ChartContainer
        config={chart.config}
        className={`${CHART_HEIGHT.tall} w-full`}
        role="region"
        aria-label={uiLabel("Category chart position over time")}
      >
        <LineChart accessibilityLayer data={chart.rows} margin={CHART_MARGIN}>
          <CartesianGrid {...GRID_PROPS} />
          <XAxis {...TIME_AXIS_PROPS} />
          <YAxis
            {...VALUE_AXIS_PROPS}
            reversed
            domain={[1, chart.depth]}
            ticks={ticksTo(chart.depth)}
            width={40}
            allowDataOverflow
          />
          <ChartTooltip content={<CategoryTooltip data={chart} />} />
          <ChartLegend
            content={
              <SeriesLegend labels={chart.seriesLabels} order={chart.keys} />
            }
          />
          {chart.keys.map((key, index) => (
            <Line
              {...LINE_PROPS}
              key={key}
              dataKey={key}
              stroke={`var(--color-${key})`}
              strokeDasharray={seriesDash(index)}
              connectNulls={false}
            />
          ))}
        </LineChart>
      </ChartContainer>
    </div>
  );
}

export function CategoryRankCard({ detail }: { detail: AppDetail }) {
  const { language, text } = useUiLanguage();
  const [range, setRange] = useQueryState("categoryRange", rangeParser);
  const [overviewMarket] = useQueryState("market", marketParser);
  const [chartMarket, setChartMarket] = useQueryState(
    "categoryMarket",
    countryParser,
  );
  const requested = chartMarket || overviewMarket;
  const country = isStorefront(detail.store, requested)
    ? requested
    : detail.country;
  const shownCountry = useDeferredValue(country);
  const shownRange = useDeferredValue(range);
  const { data } = useQuery({
    ...marketCategoryRanksOptions(detail.id),
    enabled: !detail.isCompetitor,
  });

  return (
    <Card>
      <CardHeader>
        <CardDescription>
          {text("Category ranks · {0}", [uiCountry(language, shownCountry)])}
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
        {data && data.markets.length > 1 ? (
          <MarketPills
            ariaLabel={text("Category chart market")}
            markets={data.markets}
            value={country}
            onChange={(next) => {
              if (next)
                void setChartMarket(
                  next === (overviewMarket || detail.country) ? null : next,
                );
            }}
          />
        ) : null}
        <Suspense fallback={<ChartSkeleton height={CHART_HEIGHT.tall} />}>
          <CategoryRankBody
            detail={detail}
            country={shownCountry}
            range={shownRange}
          />
        </Suspense>
      </CardContent>
    </Card>
  );
}
