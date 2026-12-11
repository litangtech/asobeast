"use client";

import type { CategoryRankSeriesItem } from "@asobeast/shared";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { SeriesLegend } from "@/components/charts/SeriesLegend";
import { SeriesTooltip } from "@/components/charts/SeriesTooltip";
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
import { useUiLanguage } from "@/components/language/UiLanguage";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartTooltip,
} from "@/components/ui/chart";
import { formatCategoryPosition, formatDayMonth } from "@/lib/format";
import { chartDepthOf } from "./category-headline";

const Y_TICKS = [1, 25, 50, 100, 150, 200, 300, 400, 500];

const ticksTo = (depth: number) => Y_TICKS.filter((tick) => tick <= depth);

export interface CategoryTrendSeries {
  key: string;
  label: string;
  ranks: CategoryRankSeriesItem;
}

function buildCategoryChart(series: CategoryTrendSeries[]) {
  const rowsByDate = new Map<string, Record<string, string | number | null>>();
  const config: ChartConfig = {};
  const seriesLabels: Record<string, string> = {};
  const observationDepths = new Map<string, number>();
  const singlePoints = new Set<string>();
  let depth = chartDepthOf(series.map(({ ranks }) => ranks));

  series.forEach(({ key, label, ranks }, index) => {
    config[key] = { label, color: seriesColor(index) };
    seriesLabels[key] = label;
    const seriesDepth = chartDepthOf([ranks]);
    if (ranks.points.filter(({ position }) => position !== null).length === 1) {
      singlePoints.add(key);
    }

    for (const point of ranks.points) {
      const row = rowsByDate.get(point.date) ?? { date: point.date };
      row[key] = point.position;
      rowsByDate.set(point.date, row);
      const observationDepth = point.depth ?? seriesDepth;
      depth = Math.max(depth, observationDepth, point.position ?? 0);
      observationDepths.set(`${point.date}:${key}`, observationDepth);
    }
  });

  return {
    rows: [...rowsByDate.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([, row]) => row),
    config,
    seriesLabels,
    observationDepths,
    singlePoints,
    keys: series.map(({ key }) => key),
    depth,
  };
}

function CategoryTooltip({
  active,
  label,
  data,
}: {
  active?: boolean;
  label?: string | number;
  data: ReturnType<typeof buildCategoryChart>;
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

export function CategoryTrendChart({
  series,
}: {
  series: CategoryTrendSeries[];
}) {
  const { text } = useUiLanguage();
  const chart = buildCategoryChart(series);

  return (
    <ChartContainer
      config={chart.config}
      className={`${CHART_HEIGHT.tall} w-full`}
      role="region"
      aria-label={text("Category chart position over time")}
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
            dot={chart.singlePoints.has(key) ? { r: 3 } : false}
            connectNulls={false}
          />
        ))}
      </LineChart>
    </ChartContainer>
  );
}
