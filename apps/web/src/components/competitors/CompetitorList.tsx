"use client";

import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useQueryState } from "nuqs";
import { toast } from "sonner";
import {
  isStorefront,
  type AppDetail,
  type CompetitorItem,
  type ListingMarket,
} from "@asobeast/shared";
import { useAuth } from "@/components/auth/use-auth";
import { AppIcon } from "@/components/AppIcon";
import { DelistedBadge } from "@/components/apps/DelistedBadge";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  closeUnlessPending,
  ConfirmActionFooter,
} from "@/components/ConfirmActionFooter";
import { Badge } from "@/components/ui/badge";
import { ExportCsvButton } from "@/components/ExportCsvButton";
import {
  failedRead,
  InlineQueryError,
} from "@/components/layout/InlineQueryError";
import { MarketPills } from "@/components/layout/MarketPills";
import { ProductPerspectiveDialog } from "@/components/products/ProductPerspectiveDialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { removeCompetitor } from "@/lib/api";
import { siblingControl, useCloseFocusHandoff } from "@/lib/focus-handoff";
import {
  competitorsOptions,
  invalidateCompetitorMutation,
  listingMarketsOptions,
} from "@/lib/queries";
import { countryParser } from "@/lib/search-params";
import {
  formatCountry,
  formatNumber,
  formatPrice,
  formatRating,
  storeLabel,
} from "@/lib/format";
import { useSingleFlight } from "@/lib/single-flight";
import { exportCompetitors } from "./competitor-csv";
import { CompetitorName } from "./CompetitorName";
import { AddCompetitorForm } from "./AddCompetitorForm";
import { CompetitorMarketManager, marketsOf } from "./CompetitorMarketManager";

const REMOVE_CONTROL = 'button[aria-label^="Remove "]';
const COMPETITOR_FIELD = "competitor-search";

const removalSuccessor = (card: HTMLElement | null): HTMLElement | null =>
  siblingControl(card, REMOVE_CONTROL) ??
  document.getElementById("add-competitor-market") ??
  document.getElementById(COMPETITOR_FIELD);

function CompetitorCard({
  id,
  competitor,
  showMissingRating,
  canManageMarkets,
  canRemoveAll,
  market,
  homeCountry,
}: {
  id: string;
  competitor: CompetitorItem;
  showMissingRating: boolean;
  canManageMarkets: boolean;
  canRemoveAll: boolean;
  market: string | null;
  homeCountry: string;
}) {
  const { text: uiLabel } = useUiLanguage();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const { handOff, onCloseAutoFocus } = useCloseFocusHandoff();
  const name = competitor.name ?? uiLabel("Untitled app");
  const markets = marketsOf(competitor);
  const productCountry =
    market ??
    (markets.includes(homeCountry) ? homeCountry : markets[0]) ??
    homeCountry;
  const snapshot = competitor.latestSnapshot;

  const mutation = useMutation({
    mutationFn: () => removeCompetitor(id, competitor.id),
    onSuccess: () => {
      invalidateCompetitorMutation(queryClient, id);
      handOff(removalSuccessor(card.current));
      setConfirmOpen(false);
      toast.success(uiLabel("Removed {0}", [name]));
    },
    onError: () => {
      toast.error(uiLabel("Could not remove {0}", [name]));
    },
  });
  const removeOnce = useSingleFlight(mutation);

  return (
    <Card ref={card} className="relative gap-0 p-4">
      <div className="flex items-start gap-4">
        <AppIcon src={competitor.iconUrl} name={competitor.name} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            <CompetitorName
              name={name}
              competitor={competitor}
              country={productCountry}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="w-fit">
                {storeLabel(competitor.store)}
              </Badge>
              {markets.map((market) => (
                <Badge
                  key={market}
                  variant="outline"
                  title={formatCountry(market)}
                >
                  {market.toUpperCase()}
                </Badge>
              ))}
              {competitor.delistedAt ? (
                <DelistedBadge since={competitor.delistedAt} />
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <CompetitorRating
              snapshot={snapshot}
              showMissing={showMissingRating}
            />
            {snapshot?.price !== null && snapshot !== null ? (
              <span>
                <UiText
                  message={formatPrice(snapshot.price, snapshot.currency)}
                />
              </span>
            ) : null}
            {snapshot?.version ? <span>v{snapshot.version}</span> : null}
          </div>
        </div>
        {canManageMarkets && (
          <div className="relative z-10">
            <CompetitorMarketManager
              id={id}
              store={competitor.store}
              country={market ?? homeCountry}
              competitor={competitor}
            />
          </div>
        )}
        {canRemoveAll && (
          <AlertDialog
            open={confirmOpen}
            onOpenChange={closeUnlessPending(
              mutation.isPending,
              setConfirmOpen,
            )}
          >
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="relative z-10"
                aria-label={uiLabel("Remove {0}", [name])}
              >
                <Trash2 />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  <UiText message="Remove" trailing />
                  {name}?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  <UiText message="This removes" trailing />
                  {name}
                  <UiText message="from the comparison. Its keyword positions are recaptured only if you add it back." />
                </AlertDialogDescription>
              </AlertDialogHeader>
              <ConfirmActionFooter
                pending={mutation.isPending}
                label={uiLabel("Remove")}
                pendingLabel="Removing…"
                onConfirm={removeOnce}
              />
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </Card>
  );
}

function CompetitorRating({
  snapshot,
  showMissing,
}: {
  snapshot?: Pick<ListingMarket, "ratingAvg" | "ratingCount"> | null;
  showMissing: boolean;
}) {
  const average = snapshot?.ratingAvg ?? null;
  const count = snapshot?.ratingCount ?? null;
  if (average !== null) {
    return (
      <span>
        ★ {formatRating(average)}
        {count !== null ? ` (${formatNumber(count)})` : ""}
      </span>
    );
  }
  if (count !== null) {
    return <UiText message="{0} ratings" values={[formatNumber(count)]} />;
  }
  return showMissing ? (
    <UiText message="No ratings for this market yet" />
  ) : null;
}

function OwnAppCard({
  app,
  market,
}: {
  app: AppDetail;
  market: string | null;
}) {
  const { text } = useUiLanguage();
  const isOtherMarket = market !== null && market !== app.country;
  const marketRead = useQuery({
    ...listingMarketsOptions(app.id),
    enabled: isOtherMarket,
  });
  const snapshot = isOtherMarket
    ? marketRead.data?.find((listing) => listing.country === market)
    : app.latestSnapshot;
  const error = isOtherMarket && failedRead(marketRead);

  return (
    <Card role="group" aria-label={text("Your own app")} className="gap-0 p-4">
      <div className="flex items-start gap-4">
        <AppIcon src={app.iconUrl} name={app.name} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="truncate font-medium">
            {app.name ?? text("Untitled app")}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="bg-(--primary-subtle)">
              <UiText message="Your own app" />
            </Badge>
            <span className="text-xs text-muted-foreground">
              {(market ?? app.country).toUpperCase()}
            </span>
          </div>
          {error ? (
            <InlineQueryError
              message={text("Could not load market ratings")}
              read={marketRead}
            />
          ) : (
            <div className="text-xs text-muted-foreground">
              {isOtherMarket && marketRead.isPending ? (
                <UiText message="Loading market ratings…" />
              ) : (
                <CompetitorRating snapshot={snapshot} showMissing />
              )}
            </div>
          )}
        </div>
        <ProductPerspectiveDialog
          product={{ store: app.store, storeAppId: app.storeAppId }}
          country={market ?? app.country}
          title={app.name ?? text("Untitled app")}
        />
      </div>
    </Card>
  );
}

export function CompetitorList({
  app,
  competitors,
}: {
  app: AppDetail;
  competitors: CompetitorItem[];
}) {
  const id = app.id;
  const { text } = useUiLanguage();
  const { isOwner, isLoading } = useAuth();
  const [market, setMarket] = useQueryState("competitorMarket", countryParser);
  const entries = competitors.map((competitor) => ({
    competitor,
    markets: marketsOf(competitor),
  }));
  const counts = new Map<string, number>();
  for (const { markets } of entries) {
    for (const country of markets) {
      counts.set(country, (counts.get(country) ?? 0) + 1);
    }
  }
  const selected = isStorefront(app.store, market) ? market : null;
  if (selected && !counts.has(selected)) counts.set(selected, 0);
  const marketRead = useQuery({
    ...competitorsOptions(id, selected ?? undefined),
    enabled: selected !== null,
  });
  const localSnapshots = new Map(
    marketRead.data?.map(({ id, latestSnapshot }) => [id, latestSnapshot]),
  );
  const visible = selected
    ? entries
        .filter(({ markets }) => markets.includes(selected))
        .map(({ competitor }) => {
          const local = localSnapshots.get(competitor.id);
          return {
            ...competitor,
            latestSnapshot: local?.country === selected ? local : null,
          };
        })
    : competitors;
  const count = visible.length;
  const marketReady = selected === null || marketRead.data !== undefined;

  return (
    <div className="flex flex-col gap-3">
      {!isLoading &&
        (isOwner ? (
          <div>
            <CompetitorMarketManager
              id={id}
              store={app.store}
              country={selected ?? app.country}
            />
          </div>
        ) : (
          <AddCompetitorForm id={id} />
        ))}
      {competitors.length > 0 ? (
        <>
          <MarketPills
            ariaLabel={text("Competitor markets")}
            allLabel={text("All competitors")}
            allCount={competitors.length}
            markets={[...counts]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([country, count]) => ({ country, count }))}
            value={selected}
            onChange={(next) => void setMarket(next)}
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-body text-muted-foreground">
              <UiText
                message={
                  count === 1
                    ? "{0} tracked competitor"
                    : "{0} tracked competitors"
                }
                values={[count]}
              />
            </p>
            <ExportCsvButton
              subject="competitors"
              aria-disabled={!marketReady || undefined}
              onClick={() => {
                if (marketReady) exportCompetitors(id, visible);
              }}
            />
          </div>
        </>
      ) : null}
      {selected !== null && failedRead(marketRead) ? (
        <InlineQueryError
          message={text("Could not load market ratings")}
          read={marketRead}
        />
      ) : null}
      {selected !== null && marketRead.isPending && !failedRead(marketRead) ? (
        <p role="status" className="text-caption text-muted-foreground">
          <UiText message="Loading market ratings…" />
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <OwnAppCard app={app} market={selected} />
        {visible.map((competitor) => (
          <CompetitorCard
            key={competitor.id}
            id={id}
            competitor={competitor}
            showMissingRating={selected !== null && marketReady}
            canManageMarkets={isOwner}
            canRemoveAll={selected === null}
            market={selected}
            homeCountry={app.country}
          />
        ))}
      </div>
    </div>
  );
}
