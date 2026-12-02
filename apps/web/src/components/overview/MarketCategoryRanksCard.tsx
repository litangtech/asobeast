"use client";

import { useQuery } from "@tanstack/react-query";
import {
  chartTablePath,
  defaultChartDevice,
  type CategoryCollection,
  type MarketCategoryCapture,
  type MarketCategoryRank,
  type Store,
} from "@asobeast/shared";
import Link from "next/link";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import {
  failedRead,
  InlineQueryError,
} from "@/components/layout/InlineQueryError";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { marketCategoryRanksOptions } from "@/lib/queries";
import { categoryChartLabel } from "./category-headline";

function Position({
  row,
  store,
  collection,
  capture,
}: {
  row: MarketCategoryRank;
  store: Store;
  collection?: CategoryCollection;
  capture?: MarketCategoryCapture | null;
}) {
  const { chart, country } = row;
  if (!chart || !capture) return <UiText message="Not captured yet" />;
  if (capture.listsNoApps) return <UiText message="No apps in this chart" />;
  const href = chartTablePath(
    {
      store,
      country,
      genre: chart.genre,
      collection: collection ?? chart.collection,
      device: defaultChartDevice(store),
    },
    { date: capture.date },
  );
  return (
    <Link
      href={href}
      className="font-mono numeric underline decoration-primary underline-offset-4 hover:decoration-2"
    >
      <span>
        {capture.position === null
          ? `>${capture.depth}`
          : `#${capture.position}`}
      </span>
    </Link>
  );
}

function MarketTable({
  markets,
  store,
}: {
  markets: MarketCategoryRank[];
  store: Store;
}) {
  const { language, text: uiLabel } = useUiLanguage();
  const names = new Intl.DisplayNames(language, { type: "region" });
  return (
    <Table
      scrollLabel={uiLabel("Category ranks by market")}
      scrollFocus="overflow"
    >
      <TableHeader>
        <TableRow>
          <TableHead scope="col">
            <UiText message="Market" />
          </TableHead>
          <TableHead scope="col">
            <UiText message="Category chart" />
          </TableHead>
          <TableHead scope="col" className="text-right">
            <UiText message="Position" />
          </TableHead>
          <TableHead scope="col" className="text-right">
            <UiText message="Grossing chart" />
          </TableHead>
          <TableHead scope="col" className="text-right">
            <UiText message="Captured" />
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {markets.map((row) => (
          <TableRow key={row.country}>
            <TableCell className="font-medium">
              <span>
                {row.country === "cn"
                  ? uiLabel("China mainland")
                  : names.of(row.country.toUpperCase())}
              </span>
            </TableCell>
            <TableCell>
              <span>
                {row.chart
                  ? categoryChartLabel(row.chart, store, uiLabel)
                  : "—"}
              </span>
            </TableCell>
            <TableCell className="text-right">
              <Position row={row} store={store} capture={row.capture} />
            </TableCell>
            <TableCell className="text-right">
              <Position
                row={row}
                store={store}
                collection="grossing"
                capture={row.grossing}
              />
              {row.grossing && row.grossing.date !== row.capture?.date ? (
                <time
                  className="block text-caption text-muted-foreground"
                  dateTime={row.grossing.date}
                >
                  {row.grossing.date}
                </time>
              ) : null}
            </TableCell>
            <TableCell className="numeric text-right text-muted-foreground">
              {row.capture ? (
                <time dateTime={row.capture.date}>{row.capture.date}</time>
              ) : (
                <span>—</span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function MarketCategoryRanksCard({
  id,
  store,
}: {
  id: string;
  store: Store;
}) {
  const { text: uiLabel } = useUiLanguage();
  const read = useQuery(marketCategoryRanksOptions(id));
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <UiText message="Category ranks by market" />
        </CardTitle>
      </CardHeader>
      <CardContent>
        {failedRead(read) ? (
          <InlineQueryError
            message={uiLabel("Category ranks could not be loaded.")}
            read={read}
          />
        ) : read.data ? (
          <MarketTable markets={read.data.markets} store={store} />
        ) : (
          <Skeleton className="h-24 w-full" />
        )}
      </CardContent>
    </Card>
  );
}
