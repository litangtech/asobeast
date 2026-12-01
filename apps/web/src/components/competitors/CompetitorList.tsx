"use client";

import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useQueryState } from "nuqs";
import { toast } from "sonner";
import type { CompetitorItem } from "@asobeast/shared";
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
import { MarketPills } from "@/components/layout/MarketPills";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { removeCompetitor } from "@/lib/api";
import { siblingControl, useCloseFocusHandoff } from "@/lib/focus-handoff";
import { invalidateCompetitorMutation } from "@/lib/queries";
import { countryParser } from "@/lib/search-params";
import {
  formatNumber,
  formatPrice,
  formatRating,
  storeLabel,
} from "@/lib/format";
import { useSingleFlight } from "@/lib/single-flight";
import { exportCompetitors } from "./competitor-csv";

const REMOVE_CONTROL = 'button[aria-label^="Remove "]';
const COMPETITOR_FIELD = "competitor-search";

const removalSuccessor = (card: HTMLElement | null): HTMLElement | null =>
  siblingControl(card, REMOVE_CONTROL) ??
  document.getElementById(COMPETITOR_FIELD);

function CompetitorCard({
  id,
  competitor,
}: {
  id: string;
  competitor: CompetitorItem;
}) {
  const { text: uiLabel } = useUiLanguage();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const { handOff, onCloseAutoFocus } = useCloseFocusHandoff();
  const name = competitor.name ?? "Untitled app";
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
    <Card ref={card} className="gap-0 p-4">
      <div className="flex items-start gap-4">
        <AppIcon src={competitor.iconUrl} name={competitor.name} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="truncate font-medium">{name}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="w-fit">
                {storeLabel(competitor.store)}
              </Badge>
              {competitor.delistedAt ? (
                <DelistedBadge since={competitor.delistedAt} />
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {snapshot?.ratingAvg !== null && snapshot !== null ? (
              <span>
                ★ {formatRating(snapshot.ratingAvg)}
                {snapshot.ratingCount !== null
                  ? ` (${formatNumber(snapshot.ratingCount)})`
                  : ""}
              </span>
            ) : null}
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
        <AlertDialog
          open={confirmOpen}
          onOpenChange={closeUnlessPending(mutation.isPending, setConfirmOpen)}
        >
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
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
      </div>
    </Card>
  );
}

export function CompetitorList({
  id,
  competitors,
}: {
  id: string;
  competitors: CompetitorItem[];
}) {
  const { text } = useUiLanguage();
  const [market, setMarket] = useQueryState("competitorMarket", countryParser);
  const entries = competitors.map((competitor) => ({
    competitor,
    markets:
      competitor.markets ??
      (competitor.latestSnapshot?.country
        ? [competitor.latestSnapshot.country]
        : []),
  }));
  const counts = new Map<string, number>();
  for (const { markets } of entries) {
    for (const country of markets) {
      counts.set(country, (counts.get(country) ?? 0) + 1);
    }
  }
  const selected = counts.has(market) ? market : null;
  const visible = selected
    ? entries
        .filter(({ markets }) => markets.includes(selected))
        .map(({ competitor }) => competitor)
    : competitors;
  const count = visible.length;

  return (
    <div className="flex flex-col gap-3">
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
              count === 1 ? "{0} tracked competitor" : "{0} tracked competitors"
            }
            values={[count]}
          />
        </p>
        <ExportCsvButton
          subject="competitors"
          onClick={() => exportCompetitors(id, visible)}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {visible.map((competitor) => (
          <CompetitorCard key={competitor.id} id={id} competitor={competitor} />
        ))}
      </div>
    </div>
  );
}
