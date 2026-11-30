"use client";

import { useState, type FormEvent, type RefObject } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  RATING_GROWTH_EVENT_TYPES,
  type RatingGrowthEvent,
  type RatingGrowthEventInput,
  type RatingGrowthEventType,
} from "@asobeast/shared";
import { UiCountry } from "@/components/language/UiFormat";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { saveGrowthEvent } from "@/lib/api/rating-growth";
import { invalidateRatingGrowth } from "@/lib/queries";
import { useSingleFlight } from "@/lib/single-flight";
import { GROWTH_EVENT_LABELS } from "./growth-format";

export function GrowthEventEditor({
  appId,
  country,
  event,
  day,
  close,
  focus,
}: {
  appId: string;
  country: string;
  event: RatingGrowthEvent | null;
  day: string;
  close: () => void;
  focus: RefObject<HTMLElement | null>;
}) {
  const { text } = useUiLanguage();
  const client = useQueryClient();
  const [type, setType] = useState<RatingGrowthEventType>(
    event?.type ?? "ratingPrompt",
  );
  const market = event?.country ?? country;
  const [scope, setScope] = useState(
    event && event.country === null ? "all" : market,
  );
  const [message, setMessage] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (input: RatingGrowthEventInput) =>
      saveGrowthEvent(appId, input, event?.id),
    onSuccess: () => {
      invalidateRatingGrowth(client, appId);
      close();
      toast.success(text(event ? "Event updated" : "Event recorded"));
    },
    onError: (error) => setMessage(error.message),
  });
  const save = useSingleFlight(mutation);
  function submit(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    if (mutation.isPending) return;
    const fields = new FormData(form.currentTarget);
    const title = String(fields.get("title") ?? "").trim();
    const start = String(fields.get("start") ?? "");
    const end = String(fields.get("end") ?? "") || null;
    setMessage(null);
    if (!title) {
      setMessage(text("Enter an event title."));
      return;
    }
    if (end && end < start) {
      setMessage(text("An event cannot end before it starts."));
      return;
    }
    save({
      title,
      type,
      start,
      end,
      country: scope === "all" ? null : scope,
      version: String(fields.get("version") ?? "").trim() || null,
      notes: String(fields.get("notes") ?? "").trim() || null,
    });
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !mutation.isPending) close();
      }}
    >
      <SheetContent
        className="overflow-y-auto"
        onCloseAutoFocus={(closeEvent) => {
          if (focus.current?.isConnected) {
            closeEvent.preventDefault();
            focus.current.focus();
          }
        }}
      >
        <SheetHeader>
          <SheetTitle>
            <UiText message={event ? "Edit event" : "Record event"} />
          </SheetTitle>
          <SheetDescription>
            <UiText message="Events mark dates on the rating growth charts." />
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={submit} className="grid gap-4 px-4 pb-4">
          <div className="grid gap-1.5">
            <Label htmlFor="growth-event-title">
              <UiText message="Title" />
            </Label>
            <Input
              id="growth-event-title"
              name="title"
              defaultValue={event?.title}
              required
              maxLength={100}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="growth-event-type">
              <UiText message="Event type" />
            </Label>
            <Select
              value={type}
              onValueChange={(value: RatingGrowthEventType) => setType(value)}
            >
              <SelectTrigger id="growth-event-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RATING_GROWTH_EVENT_TYPES.map((option) => (
                  <SelectItem key={option} value={option}>
                    <UiText message={GROWTH_EVENT_LABELS[option]} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="growth-event-start">
                <UiText message="Start date" />
              </Label>
              <Input
                id="growth-event-start"
                name="start"
                type="date"
                defaultValue={event?.start ?? day}
                required
                min="2008-07-10"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="growth-event-end">
                <UiText message="End date" />
              </Label>
              <Input
                id="growth-event-end"
                name="end"
                type="date"
                defaultValue={event?.end ?? ""}
                min="2008-07-10"
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="growth-event-market">
              <UiText message="Market" />
            </Label>
            <Select value={scope} onValueChange={setScope}>
              <SelectTrigger id="growth-event-market">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  <UiText message="All markets" />
                </SelectItem>
                {[...new Set([country, market])].map((code) => (
                  <SelectItem key={code} value={code}>
                    <UiCountry code={code} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="growth-event-version">
              <UiText message="App version" />
            </Label>
            <Input
              id="growth-event-version"
              name="version"
              defaultValue={event?.version ?? ""}
              maxLength={80}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="growth-event-notes">
              <UiText message="Notes" />
            </Label>
            <Textarea
              id="growth-event-notes"
              name="notes"
              defaultValue={event?.notes ?? ""}
              maxLength={2000}
            />
          </div>
          {message && (
            <p role="alert" className="text-caption text-destructive">
              {message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              aria-disabled={mutation.isPending || undefined}
              onClick={() => {
                if (!mutation.isPending) close();
              }}
            >
              <UiText message="Cancel" />
            </Button>
            <Button
              type="submit"
              aria-disabled={mutation.isPending || undefined}
            >
              <UiText message={mutation.isPending ? "Saving…" : "Save event"} />
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
