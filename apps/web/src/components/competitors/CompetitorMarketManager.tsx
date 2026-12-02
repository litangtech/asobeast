"use client";

import { Suspense, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  APP_STORE_STOREFRONTS,
  GOOGLE_PLAY_STOREFRONTS,
  type CompetitorItem,
  type Store,
} from "@asobeast/shared";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { UiCountry } from "@/components/language/UiFormat";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import {
  InlineQueryError,
  failedRead,
} from "@/components/layout/InlineQueryError";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { changeCompetitorMarket } from "@/lib/api";
import { competitorsOptions, invalidateCompetitorMarkets } from "@/lib/queries";
import { useSingleFlight } from "@/lib/single-flight";
import { AddCompetitorForm } from "./AddCompetitorForm";

export function marketsOf(competitor: CompetitorItem): string[] {
  return (
    competitor.markets ??
    (competitor.latestSnapshot?.country
      ? [competitor.latestSnapshot.country]
      : [])
  );
}

export function CompetitorMarketManager({
  id,
  store,
  country,
  competitor,
}: {
  id: string;
  store: Store;
  country: string;
  competitor?: { id: string; name: string | null };
}) {
  const [open, setOpen] = useState(false);
  const title = competitor ? "Manage markets" : "Add competitor";
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          id={competitor ? undefined : "add-competitor-market"}
          size="sm"
          variant={competitor ? "outline" : "default"}
        >
          {!competitor && <Plus aria-hidden />}
          <UiText message={title} />
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>
            <UiText message={title} />
          </SheetTitle>
          <SheetDescription>
            {competitor?.name ?? (
              <UiText message="Choose a market and add a competitor by name or store URL, or select an existing one." />
            )}
          </SheetDescription>
        </SheetHeader>
        {open && (
          <MarketEditor
            id={id}
            store={store}
            initial={country}
            competitorId={competitor?.id}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function MarketEditor({
  id,
  store,
  initial,
  competitorId,
}: {
  id: string;
  store: Store;
  initial: string;
  competitorId?: string;
}) {
  const { text } = useUiLanguage();
  const client = useQueryClient();
  const [country, setCountry] = useState(initial);
  const [chosen, setChosen] = useState("");
  const read = useQuery(competitorsOptions(id));
  const tracked = read.data?.find((app) => app.id === competitorId);
  const memberships = tracked ? marketsOf(tracked) : [];
  const available =
    read.data?.filter((app) => !marketsOf(app).includes(country)) ?? [];
  const mutation = useMutation({
    mutationFn: ({
      rival,
      market,
      action,
    }: {
      rival: string;
      market: string;
      action: "add" | "remove";
    }) => changeCompetitorMarket(id, rival, market, action),
    onSuccess: async (_, { action }) => {
      await invalidateCompetitorMarkets(client, id);
      toast.success(
        text(
          action === "add"
            ? "Competitor added to market"
            : "Competitor removed from market",
        ),
      );
      setChosen("");
    },
    onError: (error) => toast.error(error.message),
  });
  const change = useSingleFlight(mutation);
  const shops =
    store === "APP_STORE" ? APP_STORE_STOREFRONTS : GOOGLE_PLAY_STOREFRONTS;
  const canAdd = competitorId
    ? tracked && !memberships.includes(country)
    : available.some((app) => app.id === chosen);

  return (
    <div className="grid gap-4 px-4 pb-4">
      {competitorId && (
        <div className="grid gap-2">
          <p className="text-body font-medium">
            <UiText message="Tracked markets" />
          </p>
          {memberships.length === 0 && tracked && (
            <p className="text-caption text-muted-foreground">
              <UiText message="No tracked markets" />
            </p>
          )}
          {memberships.map((market) => (
            <div
              key={market}
              className="flex items-center justify-between gap-2"
            >
              <UiCountry code={market} />
              <Button
                variant="outline"
                size="sm"
                disabled={mutation.isPending}
                onClick={() =>
                  change({ rival: competitorId, market, action: "remove" })
                }
              >
                <UiText message="Remove from this market" />
              </Button>
            </div>
          ))}
        </div>
      )}
      <Select
        value={country}
        onValueChange={(next) => {
          setCountry(next);
          setChosen("");
        }}
      >
        <SelectTrigger aria-label={text("Competitor market")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {shops.map((code) => (
            <SelectItem key={code} value={code}>
              <UiCountry code={code} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {failedRead(read) && (
        <InlineQueryError
          message={text("Could not load competitors")}
          read={read}
        />
      )}
      {!competitorId && available.length > 0 && (
        <Select value={chosen} onValueChange={setChosen}>
          <SelectTrigger aria-label={text("Competitor library")}>
            <SelectValue placeholder={text("Choose a competitor")} />
          </SelectTrigger>
          <SelectContent>
            {available.map((app) => (
              <SelectItem key={app.id} value={app.id}>
                {app.name ?? text("Untitled app")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {(competitorId || available.length > 0) && (
        <Button
          variant="outline"
          disabled={!canAdd || mutation.isPending}
          onClick={() =>
            change({
              rival: competitorId ?? chosen,
              market: country,
              action: "add",
            })
          }
        >
          <UiText message="Track in this market" />
        </Button>
      )}
      {!competitorId && (
        <Suspense fallback={<Skeleton className="h-16" />}>
          <AddCompetitorForm key={country} id={id} country={country} />
        </Suspense>
      )}
    </div>
  );
}
