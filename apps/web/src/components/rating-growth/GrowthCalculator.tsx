"use client";

import { useId, useState } from "react";
import type {
  RatingGrowthApp,
  RatingGrowthMeasurement,
} from "@asobeast/shared";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatNumber } from "@/lib/format";

type Window = "period" | "7" | "30" | "90";

function measure(
  app: RatingGrowthApp,
  window: Window,
): RatingGrowthMeasurement {
  return window === "period"
    ? app.current
    : app.rolling[Number(window) as 7 | 30 | 90];
}

function integer(value: string): number | null {
  const number = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(number) && number > 0
    ? number
    : null;
}

export function GrowthCalculator({
  own,
  competitors,
}: {
  own: RatingGrowthApp;
  competitors: RatingGrowthApp[];
}) {
  const { text } = useUiLanguage();
  const [window, setWindow] = useState<Window>("period");
  const [chosen, setChosen] = useState("");
  const [downloadInput, setDownloadInput] = useState<string | null>(null);
  const [ratingInput, setRatingInput] = useState<string | null>(null);
  const inputId = useId();
  const eligible = [...competitors]
    .filter((app) => {
      const value = measure(app, window);
      return (
        app.active &&
        (value.netRatings ?? 0) > 0 &&
        value.status !== "anomaly" &&
        value.status !== "reset"
      );
    })
    .sort(
      (a, b) =>
        (measure(b, window).netRatings ?? 0) -
        (measure(a, window).netRatings ?? 0),
    );
  const competitor = eligible.find((app) => app.id === chosen) ?? eligible[0];
  const current = measure(own, window);
  const downloads =
    downloadInput ??
    (current.downloads === null ? "" : String(current.downloads));
  const ratings =
    ratingInput ??
    (competitor ? String(measure(competitor, window).netRatings) : "");
  const expected = integer(downloads);
  const target = integer(ratings);
  const results =
    expected && target
      ? [
          (expected / target).toFixed(1),
          ((1000 * target) / expected).toFixed(1),
          current.netRatings === null
            ? "—"
            : formatNumber(Math.max(0, target - current.netRatings)),
          current.netRatings !== null && current.netRatings > 0
            ? (target / current.netRatings).toFixed(1)
            : "—",
        ]
      : null;
  const labels = [
    "Target DPR",
    "Net ratings per 1,000 downloads",
    "Ratings gap",
    "Required improvement",
  ];

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle asChild>
          <h3>
            <UiText message="Catch-up calculator" />
          </h3>
        </CardTitle>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setWindow("period");
            setChosen("");
            setDownloadInput(null);
            setRatingInput(null);
          }}
        >
          <UiText message="Restore defaults" />
        </Button>
      </CardHeader>
      <CardContent className="grid gap-4 lg:grid-cols-2">
        <div className="grid min-w-0 gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor={`${inputId}-window`}>
              <UiText message="Calculation period" />
            </Label>
            <Select
              value={window}
              onValueChange={(value: Window) => setWindow(value)}
            >
              <SelectTrigger id={`${inputId}-window`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="period">
                  <UiText message="Selected date range" />
                </SelectItem>
                {(["7", "30", "90"] as const).map((days) => (
                  <SelectItem key={days} value={days}>
                    <UiText message="{0} days" values={[days]} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${inputId}-competitor`}>
              <UiText message="Target competitor" />
            </Label>
            <Select
              value={competitor?.id ?? ""}
              onValueChange={setChosen}
              disabled={!eligible.length}
            >
              <SelectTrigger id={`${inputId}-competitor`}>
                <SelectValue
                  placeholder={text("No competitor with usable ratings")}
                />
              </SelectTrigger>
              <SelectContent>
                {eligible.map((app) => (
                  <SelectItem key={app.id} value={app.id}>
                    <span>{app.name}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <GrowthNumber
            id={`${inputId}-downloads`}
            label="Expected downloads"
            value={downloads}
            manual={downloadInput !== null}
            setValue={setDownloadInput}
            invalid={downloadInput !== null && !expected}
          />
          <GrowthNumber
            id={`${inputId}-ratings`}
            label="Target net new ratings"
            value={ratings}
            manual={ratingInput !== null}
            setValue={setRatingInput}
            invalid={ratingInput !== null && !target}
          />
        </div>
        <div className="min-w-0 space-y-3">
          <dl className="divide-y rounded-md border">
            {labels.map((label, index) => (
              <div
                key={label}
                className="flex items-center justify-between gap-3 px-3 py-2"
              >
                <dt className="text-body">
                  <UiText message={label} />
                </dt>
                <dd className="numeric text-title">
                  {results?.[index] ?? "—"}
                  {index === 3 && results?.[index] && results[index] !== "—"
                    ? "×"
                    : ""}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-caption text-muted-foreground">
            <UiText message="Targets are planning estimates. Reaching them does not predict a higher search ranking." />
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function GrowthNumber({
  id,
  label,
  value,
  manual,
  setValue,
  invalid,
}: {
  id: string;
  label: string;
  value: string;
  manual: boolean;
  setValue: (value: string) => void;
  invalid: boolean;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>
        <UiText message={label} />
        {manual && (
          <span className="text-muted-foreground">
            <UiText message="Manual assumption" />
          </span>
        )}
      </Label>
      <Input
        id={id}
        inputMode="numeric"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
      />
      {invalid && (
        <p id={`${id}-error`} className="text-caption text-destructive">
          <UiText message="Enter a positive whole number." />
        </p>
      )}
    </div>
  );
}
