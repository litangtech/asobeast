"use client";

import { Suspense, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { RatingGrowthReport } from "@asobeast/shared";
import { AddCompetitorForm } from "@/components/competitors/AddCompetitorForm";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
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
import { changeGrowthCompetitor } from "@/lib/api/rating-growth";
import { invalidateRatingGrowthCompetitors } from "@/lib/queries";
import { useSingleFlight } from "@/lib/single-flight";

export function GrowthCompetitorPicker({
  report,
}: {
  report: RatingGrowthReport;
}) {
  const { text } = useUiLanguage();
  const [chosen, setChosen] = useState("");
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (id: string) =>
      changeGrowthCompetitor(report.own.id, report.country, id, "add"),
    onSuccess: () => {
      invalidateRatingGrowthCompetitors(client, report.own.id);
      setChosen("");
      setOpen(false);
      toast.success(text("Competitor added to rating growth"));
    },
    onError: (error) => toast.error(error.message),
  });
  const submit = useSingleFlight(mutation);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next || !mutation.isPending) setOpen(next);
      }}
    >
      <SheetTrigger asChild>
        <Button size="sm">
          <Plus aria-hidden />
          <UiText message="Add competitor" />
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>
            <UiText message="Add competitor" />
          </SheetTitle>
          <SheetDescription>
            <UiText message="Choose a tracked competitor or add one from the App Store." />
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 px-4 pb-4">
          {report.availableCompetitors.length > 0 && (
            <div className="grid gap-2">
              <Select value={chosen} onValueChange={setChosen}>
                <SelectTrigger aria-label={text("Competitor library")}>
                  <SelectValue placeholder={text("Choose a competitor")} />
                </SelectTrigger>
                <SelectContent>
                  {report.availableCompetitors.map((app) => (
                    <SelectItem key={app.id} value={app.id}>
                      <span>{app.name}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                aria-disabled={!chosen || mutation.isPending || undefined}
                onClick={() => {
                  if (chosen && !mutation.isPending) submit(chosen);
                }}
              >
                <UiText message="Track in this market" />
              </Button>
            </div>
          )}
          <Suspense fallback={<Skeleton className="h-16" />}>
            <AddCompetitorForm
              id={report.own.id}
              country={report.country}
              onAdded={(app) => submit(app.id)}
            />
          </Suspense>
        </div>
      </SheetContent>
    </Sheet>
  );
}
