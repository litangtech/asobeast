"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  RATING_GROWTH_EVENT_TYPES,
  type RatingGrowthEvent,
  type RatingGrowthEventType,
  type RatingGrowthReport,
} from "@asobeast/shared";
import { UiCountry, UiDate } from "@/components/language/UiFormat";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import {
  ConfirmActionFooter,
  closeUnlessPending,
} from "@/components/ConfirmActionFooter";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { deleteGrowthEvent } from "@/lib/api/rating-growth";
import { invalidateRatingGrowth } from "@/lib/queries";
import { useSingleFlight } from "@/lib/single-flight";
import { GrowthEventEditor } from "./GrowthEventEditor";
import { GrowthEventImpact } from "./GrowthEventImpact";
import { GROWTH_EVENT_LABELS } from "./growth-format";

export function GrowthEvents({
  report,
  owner,
  yesterday,
  eventType,
  setEventType,
  eventDay,
  setEventDay,
  showMarkers,
  onShowMarkers,
}: {
  report: RatingGrowthReport;
  owner: boolean;
  yesterday: string;
  eventType: RatingGrowthEventType | null;
  setEventType: (value: RatingGrowthEventType | null) => void;
  eventDay: string | null;
  setEventDay: (day: string | null) => void;
  showMarkers: boolean;
  onShowMarkers: (visible: boolean) => void;
}) {
  const { text } = useUiLanguage();
  const [editing, setEditing] = useState<RatingGrowthEvent | null | undefined>(
    undefined,
  );
  const previousFocus = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  const markers = [
    ...new Set(
      report.events.flatMap((event) => [
        event.start,
        ...(event.end ? [event.end] : []),
      ]),
    ),
  ]
    .filter(
      (day) =>
        day >= report.requestedRange.from && day <= report.requestedRange.to,
    )
    .sort()
    .reverse();
  const rows = report.events.filter(
    (event) => !eventType || event.type === eventType,
  );
  const selected = eventDay
    ? report.events.filter(
        (event) =>
          event.start <= eventDay && (event.end ?? event.start) >= eventDay,
      )
    : [];
  const previousEventFocus = useRef<HTMLElement | null>(null);

  return (
    <Card id="growth-events">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle asChild>
          <h3 ref={heading} tabIndex={-1}>
            <UiText message="Growth events" />
          </h3>
        </CardTitle>
        <div className="flex flex-wrap gap-2">
          <Select
            value={eventType ?? "all"}
            onValueChange={(value) =>
              setEventType(
                value === "all" ? null : (value as RatingGrowthEventType),
              )
            }
          >
            <SelectTrigger aria-label={text("Filter events by type")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">
                <UiText message="All event types" />
              </SelectItem>
              {RATING_GROWTH_EVENT_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  <UiText message={GROWTH_EVENT_LABELS[type]} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            aria-pressed={showMarkers}
            onClick={() => onShowMarkers(!showMarkers)}
          >
            <UiText message="Chart markers" />
          </Button>
          {owner && (
            <Button
              size="sm"
              onClick={(click) => {
                previousFocus.current = click.currentTarget;
                setEditing(null);
              }}
            >
              <Plus aria-hidden />
              <UiText message="Record event" />
            </Button>
          )}
        </div>
      </CardHeader>
      {markers.length > 0 && (
        <CardContent className="flex flex-wrap items-center gap-2 text-caption">
          <span className="text-muted-foreground">
            <UiText message="Events by date" />
          </span>
          {markers.slice(0, 8).map((day) => (
            <Button
              key={day}
              size="sm"
              variant="ghost"
              onClick={(press) => {
                previousEventFocus.current = press.currentTarget;
                setEventDay(day);
              }}
            >
              <UiDate value={day} />
            </Button>
          ))}
        </CardContent>
      )}
      {rows.length === 0 ? (
        <CardContent>
          <p className="text-center text-muted-foreground">
            <UiText
              message={
                eventType
                  ? "No events match this filter."
                  : "No events in this date range."
              }
            />
          </p>
        </CardContent>
      ) : (
        <Table className="min-w-[520px]" scrollLabel={text("Growth events")}>
          <TableHeader>
            <TableRow>
              {["Date", "Event", "Market", "Actions"].map((label) => (
                <TableHead key={label}>
                  <UiText message={label} />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((event) => (
              <TableRow key={event.id}>
                <TableCell>
                  <UiDate value={event.start} />
                  {event.end && (
                    <>
                      {" "}
                      – <UiDate value={event.end} />
                    </>
                  )}
                </TableCell>
                <TableCell>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-auto max-w-72 whitespace-normal justify-start text-left"
                    onClick={(press) => {
                      previousEventFocus.current = press.currentTarget;
                      setEventDay(
                        event.start < report.requestedRange.from
                          ? report.requestedRange.from
                          : event.start,
                      );
                    }}
                  >
                    <span>{event.title}</span>
                  </Button>
                  <span className="ml-2 text-caption text-muted-foreground">
                    <UiText message={GROWTH_EVENT_LABELS[event.type]} />
                  </span>
                </TableCell>
                <TableCell>
                  {event.country ? (
                    <UiCountry code={event.country} />
                  ) : (
                    <UiText message="All markets" />
                  )}
                </TableCell>
                <TableCell>
                  {owner && (
                    <div className="flex gap-1">
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={text("Edit {0}", [event.title])}
                        onClick={(click) => {
                          previousFocus.current = click.currentTarget;
                          setEditing(event);
                        }}
                      >
                        <Pencil aria-hidden />
                      </Button>
                      <RemoveEvent
                        event={event}
                        appId={report.own.id}
                        focus={() => heading.current?.focus()}
                      />
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {editing !== undefined && (
        <GrowthEventEditor
          appId={report.own.id}
          event={editing}
          country={report.country}
          day={yesterday}
          focus={previousFocus}
          close={() => setEditing(undefined)}
        />
      )}
      <Sheet
        open={eventDay !== null}
        onOpenChange={(open) => {
          if (!open) setEventDay(null);
        }}
      >
        <SheetContent
          className="overflow-y-auto"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (previousEventFocus.current ?? heading.current)?.focus();
          }}
        >
          <SheetHeader>
            <SheetTitle>
              <UiText message="Growth events" />
            </SheetTitle>
            <SheetDescription>
              <UiDate value={eventDay} />
            </SheetDescription>
          </SheetHeader>
          <div className="grid gap-4 px-4 pb-4">
            {selected.map((event) => (
              <article key={event.id} className="space-y-2">
                <h4 className="text-subtitle">{event.title}</h4>
                <p className="text-caption text-muted-foreground">
                  <UiText message={GROWTH_EVENT_LABELS[event.type]} />
                  {event.version && <span> · {event.version}</span>}
                </p>
                {event.notes && (
                  <p className="wrap-anywhere whitespace-pre-wrap">
                    {event.notes}
                  </p>
                )}
                <GrowthEventImpact
                  appId={report.own.id}
                  country={report.country}
                  event={event}
                  yesterday={yesterday}
                />
              </article>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </Card>
  );
}

function RemoveEvent({
  event,
  appId,
  focus,
}: {
  event: RatingGrowthEvent;
  appId: string;
  focus: () => void;
}) {
  const { text } = useUiLanguage();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const mutation = useMutation({
    mutationFn: () => deleteGrowthEvent(appId, event.id),
    onSuccess: () => {
      setOpen(false);
      focus();
      invalidateRatingGrowth(client, appId);
    },
    onError: (error) => toast.error(error.message),
  });
  const remove = useSingleFlight(mutation);
  return (
    <AlertDialog
      open={open}
      onOpenChange={closeUnlessPending(mutation.isPending, setOpen)}
    >
      <AlertDialogTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={text("Delete {0}", [event.title])}
        >
          <Trash2 aria-hidden />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            <UiText message="Delete event?" />
          </AlertDialogTitle>
          <AlertDialogDescription>
            <UiText message="This removes the event from the growth charts." />
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ConfirmActionFooter
          pending={mutation.isPending}
          label={text("Delete event")}
          pendingLabel={text("Deleting…")}
          onConfirm={() => remove()}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}
