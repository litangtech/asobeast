"use client";

import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { useState } from "react";
import type { FormEvent } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import type {
  CompetitorItem,
  Store,
  StoreSearchResult,
} from "@asobeast/shared";
import { StoreSearchField } from "@/components/apps/StoreSearchField";
import { useStoreSearch } from "@/components/apps/useStoreSearch";
import { Button } from "@/components/ui/button";
import { addCompetitor, ApiError } from "@/lib/api";
import { storeLabel } from "@/lib/format";
import { appDetailOptions, invalidateCompetitorMutation } from "@/lib/queries";
import { useSingleFlight } from "@/lib/single-flight";

const STORE_URL_EXAMPLES: Record<Store, string> = {
  APP_STORE: "Focus Timer or https://apps.apple.com/us/app/name/id123456789",
  GOOGLE_PLAY:
    "Focus Timer or https://play.google.com/store/apps/details?id=com.example.app",
};

export function AddCompetitorForm({
  id,
  country,
  onAdded,
}: {
  id: string;
  country?: string;
  onAdded?: (competitor: CompetitorItem) => void;
}) {
  const { text: uiLabel } = useUiLanguage();
  const queryClient = useQueryClient();
  const { data: detail } = useSuspenseQuery(appDetailOptions(id));
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const market = country ?? detail.country;
  const search = useStoreSearch(detail.store, market, url);

  const mutation = useMutation({
    mutationFn: (value: string) => addCompetitor(id, value),
    onSuccess: (competitor) => {
      invalidateCompetitorMutation(queryClient, id);
      setUrl("");
      onAdded?.(competitor);
      toast.success(uiLabel("Added {0}", [competitor.name ?? "competitor"]));
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.envelope.statusCode === 501) {
          setNote(err.envelope.message);
        } else {
          setError(err.envelope.message);
        }
        return;
      }
      setError("Could not reach the api to add this competitor");
    },
  });
  const addOnce = useSingleFlight(mutation);
  const inert = mutation.isPending || url.trim() === "";

  function clearOutcome() {
    setError(null);
    setNote(null);
  }

  function changeUrl(next: string) {
    clearOutcome();
    setUrl(next);
  }

  function add(value: string) {
    clearOutcome();
    addOnce(value);
  }

  function pick(result: StoreSearchResult) {
    add(result.storeAppId);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inert) return;
    clearOutcome();
    const { input } = search;
    if (input.kind === "url") return add(url);
    if (input.kind === "invalid") return setError(input.message);
    const message = search.enterName(pick);
    if (message) setError(message);
  }

  return (
    <form onSubmit={submit}>
      <StoreSearchField
        id="competitor-search"
        label={uiLabel("Competitor name or {0} URL", [
          storeLabel(detail.store),
        ])}
        hint={uiLabel(
          "Type a name to search, or paste a store URL. A new competitor gets positions on the next keyword check.",
        )}
        placeholder={STORE_URL_EXAMPLES[detail.store]}
        store={detail.store}
        country={market}
        value={url}
        onChange={changeUrl}
        onPick={pick}
        search={search}
        error={error}
        note={note}
      >
        <Button type="submit" aria-disabled={inert || undefined}>
          {mutation.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
          {mutation.isPending ? (
            <UiText message="Adding…" />
          ) : (
            <UiText message="Add competitor" />
          )}
        </Button>
      </StoreSearchField>
    </form>
  );
}
