"use client";

import { useQuery } from "@tanstack/react-query";
import { useQueryStates } from "nuqs";
import type {
  RatingGrowthLag,
  RatingGrowthRange,
  TrackedKeywordItem,
} from "@asobeast/shared";
import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import {
  InlineQueryError,
  failedRead,
} from "@/components/layout/InlineQueryError";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ratingGrowthCorrelationOptions } from "@/lib/queries";
import { ratingGrowthParsers } from "@/lib/search-params";

export function GrowthCorrelation({
  appId,
  range,
  country,
  keywords,
}: {
  appId: string;
  range: RatingGrowthRange;
  country: string;
  keywords: TrackedKeywordItem[];
}) {
  const { text } = useUiLanguage();
  const [state, setState] = useQueryStates({
    growthCorrelationKeyword: ratingGrowthParsers.growthCorrelationKeyword,
    growthLag: ratingGrowthParsers.growthLag,
  });
  const keywordId = keywords.some(
    ({ keywordId }) => keywordId === state.growthCorrelationKeyword,
  )
    ? state.growthCorrelationKeyword
    : null;
  const read = useQuery({
    ...ratingGrowthCorrelationOptions(
      appId,
      range,
      country,
      keywordId ?? "",
      Number(state.growthLag) as RatingGrowthLag,
    ),
    enabled: keywordId !== null,
  });
  return (
    <div className="space-y-2 border-t pt-3 text-caption">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-subtitle">
          <UiText message="Ratings and rank correlation" />
        </h4>
        <div className="flex flex-wrap gap-2">
          <Select
            value={keywordId ?? ""}
            onValueChange={(value) =>
              void setState({ growthCorrelationKeyword: value })
            }
          >
            <SelectTrigger aria-label={text("Correlation keyword")}>
              <SelectValue placeholder={text("Choose a keyword")} />
            </SelectTrigger>
            <SelectContent>
              {keywords.map(({ keywordId, text: keyword }) => (
                <SelectItem key={keywordId} value={keywordId}>
                  <span>{keyword}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={state.growthLag}
            onValueChange={(value: "0" | "7" | "14") =>
              void setState({ growthLag: value })
            }
          >
            <SelectTrigger aria-label={text("Rank change lag")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["0", "7", "14"] as const).map((value) => (
                <SelectItem key={value} value={value}>
                  <UiText message="{0} days" values={[value]} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {failedRead(read) && (
        <InlineQueryError
          message={text("Correlation could not be loaded")}
          read={read}
        />
      )}
      {keywordId && read.isFetching && (
        <p role="status">
          <UiText message="Checking rating history…" />
        </p>
      )}
      {read.data && (
        <p>
          <UiText
            message={
              read.data.coefficient === null
                ? "Correlation is unavailable with fewer than 30 valid pairs or no variation."
                : "Spearman correlation {0}"
            }
            values={[read.data.coefficient?.toFixed(2) ?? "—"]}
          />{" "}
          <UiText
            message="{0} valid pairs · {1} missing"
            values={[read.data.samples, read.data.missingPairs]}
          />
        </p>
      )}
      <p className="text-muted-foreground">
        <UiText message="Correlation uses daily rank improvements. It does not show that ratings cause changes in rank." />
      </p>
    </div>
  );
}
