"use client";

import { useMemo } from "react";
import {
  createColumnHelper,
  flexRender,
  useTable,
} from "@tanstack/react-table";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useQueryStates } from "nuqs";
import { MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import type { RatingGrowthApp, RatingGrowthReport } from "@asobeast/shared";
import { AppIcon } from "@/components/AppIcon";
import { CompetitorMarketManager } from "@/components/competitors/CompetitorMarketManager";
import { dataTableFeatures } from "@/components/data-table/table-features";
import { SortableHeader } from "@/components/data-table/SortableHeader";
import { UiDate } from "@/components/language/UiFormat";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { changeGrowthCompetitor } from "@/lib/api/rating-growth";
import { invalidateCompetitorMarkets } from "@/lib/queries";
import { ratingGrowthParsers } from "@/lib/search-params";
import { useSingleFlight } from "@/lib/single-flight";
import { growthDelta, growthValue } from "./growth-format";

const METRICS = [
  "ratingCount",
  "netRatings",
  "downloads",
  "dpr",
  "averageRating",
  "gap",
] as const;
type Metric = (typeof METRICS)[number];
const numericColumns = new Set<string>(METRICS);
const LABELS: Record<Metric, string> = {
  ratingCount: "Total ratings",
  netRatings: "Net new ratings",
  downloads: "Downloads",
  dpr: "DPR",
  averageRating: "Average rating",
  gap: "Ratings gap",
};

const helper = createColumnHelper<typeof dataTableFeatures, RatingGrowthApp>();
const PAGE_SIZE = 8;

const valueOf = (
  metric: Metric,
  row: RatingGrowthApp,
  own: RatingGrowthApp,
) => {
  if (metric !== "gap") return row.current[metric];
  const ownCount = own.current.netRatings;
  const theirCount = row.current.netRatings;
  return ownCount === null || theirCount === null || row.isOwn
    ? null
    : theirCount - ownCount;
};

export function GrowthCompetitors({
  report,
  owner,
  selected,
  onSelection,
}: {
  report: RatingGrowthReport;
  owner: boolean;
  selected: string[];
  onSelection: (ids: string[]) => void;
}) {
  const { text } = useUiLanguage();
  const [filters, setFilters] = useQueryStates({
    growthSort: ratingGrowthParsers.growthSort,
    growthDir: ratingGrowthParsers.growthDir,
    growthSearch: ratingGrowthParsers.growthSearch,
    growthPage: ratingGrowthParsers.growthPage,
  });
  const sort = filters.growthSort;
  const { own, competitors } = report;
  const needle = filters.growthSearch?.trim().toLowerCase() ?? "";
  const filtered = useMemo(
    () =>
      competitors
        .filter((app) => app.name.toLowerCase().includes(needle))
        .sort((a, b) => {
          const left = valueOf(sort, a, own);
          const right = valueOf(sort, b, own);
          if (left === null)
            return right === null ? a.name.localeCompare(b.name) : 1;
          if (right === null) return -1;
          return (left - right) * (filters.growthDir === "desc" ? -1 : 1);
        }),
    [competitors, filters.growthDir, needle, own, sort],
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.max(1, Math.min(filters.growthPage, pages));
  const rows = useMemo(
    () => [own, ...filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)],
    [filtered, own, page],
  );
  const columns = helper.columns([
    helper.display({
      id: "app",
      header: () => <UiText message="App" />,
      cell: ({ row }) => {
        const app = row.original;
        const checked = selected.includes(app.id);
        return (
          <div className="flex items-center gap-2">
            {!app.isOwn && (
              <Checkbox
                aria-label={text("Compare {0} on the chart", [app.name])}
                checked={checked}
                aria-disabled={(!checked && selected.length >= 5) || undefined}
                onCheckedChange={() => {
                  if (checked || selected.length < 5)
                    onSelection(
                      checked
                        ? selected.filter((id) => id !== app.id)
                        : [...selected, app.id],
                    );
                }}
              />
            )}
            <AppIcon src={app.iconUrl} name={app.name} size={24} />
            <div className="grid text-left">
              <span className="font-medium">{app.name}</span>
              {app.isOwn && (
                <span className="text-caption text-muted-foreground">
                  <UiText message="Yours" />
                </span>
              )}
            </div>
          </div>
        );
      },
    }),
    ...METRICS.map((metric) =>
      helper.display({
        id: metric,
        header: () => (
          <SortableHeader
            label={LABELS[metric]}
            column={{
              getIsSorted: () => (sort === metric ? filters.growthDir : false),
              getToggleSortingHandler: () => () =>
                void setFilters({
                  growthSort: metric,
                  growthDir:
                    sort === metric
                      ? filters.growthDir === "asc"
                        ? "desc"
                        : "asc"
                      : metric === "dpr"
                        ? "asc"
                        : "desc",
                  growthPage: 1,
                }),
            }}
          />
        ),
        cell: ({ row }) => (
          <CompetitorMetric app={row.original} own={own} metric={metric} />
        ),
      }),
    ),
    helper.display({
      id: "state",
      header: () => <UiText message="Data status" />,
      cell: ({ row }) => <AppState app={row.original} />,
    }),
    helper.display({
      id: "actions",
      header: () => (
        <span className="sr-only">
          <UiText message="Actions" />
        </span>
      ),
      cell: ({ row }) =>
        owner && !row.original.isOwn ? (
          <div className="flex items-center justify-end gap-1">
            <CompetitorMarketManager
              id={report.own.id}
              store="APP_STORE"
              country={report.country}
              competitor={row.original}
            />
            <CompetitorActions report={report} app={row.original} />
          </div>
        ) : null,
    }),
  ]);
  const table = useTable({
    features: dataTableFeatures,
    data: rows,
    columns,
    getRowId: (row) => row.id,
  });

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle asChild>
          <h3>
            <UiText message="Competitor comparison" />
          </h3>
        </CardTitle>
        <div className="flex flex-wrap gap-2">
          {competitors.length > 0 && (
            <Input
              className="w-44"
              value={filters.growthSearch ?? ""}
              aria-label={text("Search competitors")}
              placeholder={text("Search competitors")}
              onChange={(event) =>
                void setFilters({
                  growthSearch: event.target.value || null,
                  growthPage: 1,
                })
              }
            />
          )}
          {owner && (
            <CompetitorMarketManager
              id={report.own.id}
              store="APP_STORE"
              country={report.country}
            />
          )}
        </div>
      </CardHeader>
      <Table
        scrollLabel={text("Competitor comparison")}
        className="min-w-[800px]"
      >
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableHead
                  key={header.id}
                  className={
                    numericColumns.has(header.column.id)
                      ? "text-right"
                      : undefined
                  }
                  aria-sort={
                    sort === header.column.id
                      ? filters.growthDir === "asc"
                        ? "ascending"
                        : "descending"
                      : undefined
                  }
                >
                  {flexRender(
                    header.column.columnDef.header,
                    header.getContext(),
                  )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className={
                    numericColumns.has(cell.column.id)
                      ? "numeric text-right"
                      : undefined
                  }
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <CardContent className="flex flex-wrap items-center justify-between gap-2 text-caption text-muted-foreground">
        <span>
          <UiText
            message={
              competitors.length === 0
                ? "Add a competitor to compare rating growth in this market."
                : filtered.length === 0
                  ? "No matching competitors."
                  : "{0} competitors"
            }
            values={[filtered.length]}
          />
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => void setFilters({ growthPage: page - 1 })}
            >
              <UiText message="Previous" />
            </Button>
            <span>
              <UiText message="Page {0} of {1}" values={[page, pages]} />
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= pages}
              onClick={() => void setFilters({ growthPage: page + 1 })}
            >
              <UiText message="Next" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CompetitorMetric({
  app,
  metric,
  own,
}: {
  app: RatingGrowthApp;
  metric: Metric;
  own: RatingGrowthApp;
}) {
  const value = valueOf(metric, app, own);
  const delta =
    metric === "netRatings" || metric === "averageRating"
      ? growthDelta(value, app.previous[metric], metric)
      : null;
  return (
    <div className="grid">
      <span>
        {growthValue(metric === "gap" ? "netRatings" : metric, value)}
      </span>
      {metric === "downloads" && value !== null && (
        <span className="text-caption text-muted-foreground">
          <UiText message="App Store Connect" />
        </span>
      )}
      {metric === "ratingCount" && value !== null && (
        <span className="text-caption text-muted-foreground">
          <UiDate value={app.current.range.to} />
        </span>
      )}
      {delta !== null && (
        <span className="text-caption text-muted-foreground">
          {delta > 0 ? "+" : ""}
          {delta.toFixed(1)}
          {metric === "netRatings" ? "%" : " ★"}
        </span>
      )}
    </div>
  );
}

function AppState({ app }: { app: RatingGrowthApp }) {
  let message = "Available";
  if (app.unavailable) message = "Not listed in this market";
  else if (!app.active) message = "Paused";
  else if (app.current.status === "anomaly") message = "Unusual rating change";
  else if (!app.ratingAsOf || app.current.netRatings === null)
    message = "Collecting rating history";
  return (
    <div className="grid gap-1 text-caption">
      <span>
        <UiText message={message} />
      </span>
      {app.trackedSince && (
        <span className="text-muted-foreground">
          <UiText message="Tracked since" /> <UiDate value={app.trackedSince} />
        </span>
      )}
    </div>
  );
}

function CompetitorActions({
  report,
  app,
}: {
  report: RatingGrowthReport;
  app: RatingGrowthApp;
}) {
  const { text } = useUiLanguage();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (action: "pause" | "resume") =>
      changeGrowthCompetitor(report.own.id, report.country, app.id, action),
    onSuccess: () => invalidateCompetitorMarkets(client, report.own.id),
    onError: (error) => toast.error(error.message),
  });
  const change = useSingleFlight(mutation);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={text("Actions for {0}", [app.name])}
          aria-disabled={mutation.isPending || undefined}
        >
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          disabled={mutation.isPending}
          onSelect={() => change(app.active ? "pause" : "resume")}
        >
          <UiText message={app.active ? "Pause" : "Resume"} />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
