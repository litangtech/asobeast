"use client";

import type { FormEvent, ReactNode } from "react";
import {
  APP_STORE_STOREFRONTS,
  type RatingGrowthRange,
} from "@asobeast/shared";
import { RefreshCw, Download } from "lucide-react";
import { UiCountry } from "@/components/language/UiFormat";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/ui/info-tip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type GrowthPreset = "7d" | "30d" | "90d" | "custom";
const PRESETS: Record<GrowthPreset, string> = {
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
  custom: "Custom range",
};

export function GrowthToolbar({
  country,
  setCountry,
  preset,
  setPreset,
  range,
  setDates,
  yesterday,
  canRefresh,
  busy,
  refresh,
  exportCsv,
  progress,
}: {
  country: string;
  setCountry: (country: string) => void;
  preset: GrowthPreset;
  setPreset: (preset: GrowthPreset) => void;
  range: RatingGrowthRange;
  setDates: (range: RatingGrowthRange) => void;
  yesterday: string;
  canRefresh: boolean;
  busy: boolean;
  refresh: () => void;
  exportCsv?: () => void;
  progress?: ReactNode;
}) {
  const { text } = useUiLanguage();
  function submitDates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setDates({ from: String(data.get("from")), to: String(data.get("to")) });
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-title">
            <UiText message="Rating growth" />
          </h2>
          <Select value={country} onValueChange={setCountry}>
            <SelectTrigger aria-label={text("Market")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {APP_STORE_STOREFRONTS.map((code) => (
                <SelectItem key={code} value={code}>
                  <UiCountry code={code} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={preset}
            onValueChange={(value: GrowthPreset) => setPreset(value)}
          >
            <SelectTrigger aria-label={text("Date range")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(PRESETS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  <UiText message={label} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <InfoTip
            label="How rating growth is calculated"
            title="Downloads per rating"
            summary="DPR is the number of reported downloads per net new App Store rating. Ratings are UTC observations and the download days come from Apple. A lower DPR describes this period’s efficiency, not a change in search rankings."
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {progress}
          {canRefresh && (
            <Button
              variant="outline"
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) refresh();
              }}
            >
              <RefreshCw aria-hidden className={cn(busy && "animate-spin")} />
              <UiText message={busy ? "Queuing collection…" : "Refresh"} />
            </Button>
          )}
          <Button
            variant="outline"
            aria-disabled={!exportCsv || undefined}
            onClick={exportCsv}
          >
            <Download aria-hidden />
            <UiText message="Export CSV" />
          </Button>
        </div>
      </div>
      {preset === "custom" && (
        <form
          key={`${range.from}-${range.to}`}
          onSubmit={submitDates}
          className="flex flex-wrap items-end gap-2"
        >
          <div className="space-y-1.5">
            <Label htmlFor="growth-from">
              <UiText message="From" />
            </Label>
            <Input
              id="growth-from"
              name="from"
              type="date"
              defaultValue={range.from}
              min="2008-07-10"
              max={yesterday}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="growth-to">
              <UiText message="To" />
            </Label>
            <Input
              id="growth-to"
              name="to"
              type="date"
              defaultValue={range.to}
              min="2008-07-10"
              max={yesterday}
              required
            />
          </div>
          <Button type="submit" variant="outline">
            <UiText message="Apply dates" />
          </Button>
        </form>
      )}
    </div>
  );
}
