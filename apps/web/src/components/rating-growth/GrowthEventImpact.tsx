"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { addUtcDays, type RatingGrowthEvent } from "@asobeast/shared";
import { UiDate } from "@/components/language/UiFormat";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ratingGrowthOptions } from "@/lib/queries";
import { growthValue } from "./growth-format";

export function GrowthEventImpact({
  appId,
  country,
  event,
  yesterday,
}: {
  appId: string;
  country: string;
  event: RatingGrowthEvent;
  yesterday: string;
}) {
  const { text } = useUiLanguage();
  const [days, setDays] = useState("7");
  const end = event.end ?? event.start;
  const before = {
    from: addUtcDays(event.start, -Number(days)),
    to: addUtcDays(event.start, -1),
  };
  const after = { from: addUtcDays(end, 1), to: addUtcDays(end, Number(days)) };
  const beforeRead = useQuery({
    ...ratingGrowthOptions(appId, { ...before, country, competitorIds: [] }),
    enabled: before.from >= "2008-07-10" && before.to <= yesterday,
  });
  const afterRead = useQuery({
    ...ratingGrowthOptions(appId, { ...after, country, competitorIds: [] }),
    enabled: after.to <= yesterday,
  });
  const older = beforeRead.data?.own.current;
  const newer = afterRead.data?.own.current;
  const loading = beforeRead.isFetching || afterRead.isFetching;
  const overlaps = [
    ...(beforeRead.data?.events ?? []),
    ...(afterRead.data?.events ?? []),
  ].some(({ id }) => id !== event.id);
  const hasRatings = older?.netRatings != null && newer?.netRatings != null;
  return (
    <div className="space-y-2 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-subtitle">
          <UiText message="Before and after" />
        </h4>
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger aria-label={text("Event comparison window")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {["7", "14", "30"].map((value) => (
              <SelectItem key={value} value={value}>
                <UiText message="{0} days" values={[value]} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-caption text-muted-foreground">
        <UiText message="Event days are excluded. Changes may have other causes." />
      </p>
      {loading ? (
        <p role="status">
          <UiText message="Checking rating history…" />
        </p>
      ) : !hasRatings ? (
        <p>
          <UiText
            message={
              beforeRead.isError || afterRead.isError
                ? "Comparison could not be loaded"
                : "Waiting for complete before and after periods"
            }
          />
        </p>
      ) : (
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt>
              <UiText message="Before" />
            </dt>
            <dd>
              <UiDate value={before.from} /> – <UiDate value={before.to} />
            </dd>
            <dd className="numeric">
              <UiText
                message="{0} net ratings · DPR {1}"
                values={[
                  growthValue("netRatings", older.netRatings),
                  growthValue("dpr", older.dpr),
                ]}
              />
            </dd>
          </div>
          <div>
            <dt>
              <UiText message="After" />
            </dt>
            <dd>
              <UiDate value={after.from} /> – <UiDate value={after.to} />
            </dd>
            <dd className="numeric">
              <UiText
                message="{0} net ratings · DPR {1}"
                values={[
                  growthValue("netRatings", newer.netRatings),
                  growthValue("dpr", newer.dpr),
                ]}
              />
            </dd>
          </div>
        </dl>
      )}
      {overlaps && (
        <p className="text-caption text-warning">
          <UiText message="Other events overlap these periods." />
        </p>
      )}
    </div>
  );
}
