"use client";

import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import { Suspense } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import type { Options } from "nuqs";
import { toast } from "sonner";
import {
  REVIEW_REPLY_STATES,
  REVIEW_SORTS,
  type ReviewReplyState,
  type ReviewSort,
} from "@asobeast/shared";
import { SearchInput } from "@/components/data-table/SearchInput";
import { ExportCsvButton } from "@/components/ExportCsvButton";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  REVIEWS_EXPORT_LIMIT,
  reviewsExportOptions,
  reviewsOptions,
} from "@/lib/queries";
import { literalOf } from "@/lib/literal";
import { RATINGS_RANGES, rangeLabel, type RatingsRange } from "@/lib/ranges";
import { hasSearchTerms } from "@/lib/search-text";
import { useSingleFlight } from "@/lib/single-flight";
import {
  EXPORT_ORDER,
  exportReviews,
  truncatedExportNotice,
} from "./review-csv";
import {
  countsFilters,
  reviewFilters,
  type ReviewView,
} from "./review-filters";
import { matchesReviewQuery } from "./review-search";
import { shownReplyStates } from "./reply-state";
import { ReplyGuidelinesDialog } from "./ReplyGuidelinesDialog";

const STAR_FILTERS = [5, 4, 3, 2, 1] as const;
const ALL = "all";

const SORT_OPTIONS: { value: ReviewSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "lowest", label: "Lowest first" },
];

export interface ReviewsToolbarProps {
  id: string;
  view: ReviewView;
  query: string;
  onScore: (score: number | null) => void;
  onVersion: (version: string) => void;
  onSince: (since: RatingsRange | null) => void;
  onReplyState: (state: ReviewReplyState | null) => void;
  onSort: (sort: ReviewSort) => void;
  onQuery: (query: string, options: Options) => void;
}

function VersionSelect({
  id,
  country,
  version,
  onChange,
}: {
  id: string;
  country?: string;
  version: string;
  onChange: (next: string) => void;
}) {
  const { text: uiLabel } = useUiLanguage();
  const { data } = useSuspenseQuery(
    reviewsOptions(id, country ? { country } : {}),
  );

  return (
    <Select
      value={version || ALL}
      onValueChange={(next) => onChange(next === ALL ? "" : next)}
    >
      <SelectTrigger
        className="w-[140px]"
        aria-label={uiLabel("Filter by version")}
      >
        <SelectValue placeholder={uiLabel("All versions")} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>
          <UiText message="All versions" />
        </SelectItem>
        {data.versions.map((item) => (
          <SelectItem key={item} value={item}>
            v{item}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ReplyStateSelect({
  id,
  view,
  onChange,
}: {
  id: string;
  view: ReviewView;
  onChange: (next: ReviewReplyState | null) => void;
}) {
  const { text: uiLabel } = useUiLanguage();
  const { data } = useQuery(reviewsOptions(id, countsFilters(view)));

  return (
    <Select
      value={view.replyState ?? ALL}
      onValueChange={(next) =>
        onChange(literalOf(REVIEW_REPLY_STATES, next) ?? null)
      }
    >
      <SelectTrigger
        className="w-[170px]"
        aria-label={uiLabel("Filter by reply state")}
      >
        <SelectValue placeholder={uiLabel("Any reply state")} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>
          <UiText message="Any reply state" />
        </SelectItem>
        {shownReplyStates(data?.counts, view.replyState).map((option) => (
          <SelectItem key={option.value} value={option.value}>
            <UiText message={option.label} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function SinceSelect({
  since,
  onChange,
}: {
  since: RatingsRange | null;
  onChange: (next: RatingsRange | null) => void;
}) {
  const { text: uiLabel } = useUiLanguage();
  return (
    <Select
      value={since ?? ALL}
      onValueChange={(next) =>
        onChange(literalOf(RATINGS_RANGES, next) ?? null)
      }
    >
      <SelectTrigger
        className="w-[150px]"
        aria-label={uiLabel("Filter by date")}
      >
        <SelectValue placeholder={uiLabel("Any time")} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>
          <UiText message="Any time" />
        </SelectItem>
        {RATINGS_RANGES.map((preset) => (
          <SelectItem key={preset} value={preset}>
            {rangeLabel(preset)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ExportReviewsButton({
  id,
  view,
  query,
}: {
  id: string;
  view: ReviewView;
  query: string;
}) {
  const { text: uiLabel } = useUiLanguage();
  const queryClient = useQueryClient();
  const filters = reviewFilters(view);
  const { data } = useQuery(reviewsOptions(id, filters));
  const exporting = useMutation({
    mutationFn: () => queryClient.fetchQuery(reviewsExportOptions(id, filters)),
    onSuccess: (list) => {
      const rows = list.reviews.filter((review) =>
        matchesReviewQuery(review, query),
      );
      if (rows.length === 0) {
        toast.info(uiLabel("Nothing to export: no review matches this search"));
        return;
      }
      exportReviews(id, rows);
      const notice = truncatedExportNotice(
        list,
        view.sort,
        hasSearchTerms(query) ? rows.length : null,
      );
      if (notice) toast.info(notice);
    },
    onError: () => {
      toast.error(uiLabel("Could not export reviews"));
    },
  });
  const exportOnce = useSingleFlight(exporting);

  return (
    <ExportCsvButton
      subject="reviews"
      className="ml-auto"
      disabled={(data?.total ?? 0) === 0 || exporting.isPending}
      onClick={() => exportOnce()}
      title={uiLabel("Exports the {0} {1} reviews that match the filters", [
        EXPORT_ORDER[view.sort],
        REVIEWS_EXPORT_LIMIT,
      ])}
    />
  );
}

export function ReviewsToolbar({
  id,
  view,
  query,
  onScore,
  onVersion,
  onSince,
  onReplyState,
  onSort,
  onQuery,
}: ReviewsToolbarProps) {
  const { text: uiLabel } = useUiLanguage();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        className="flex flex-wrap gap-1.5"
        role="group"
        aria-label={uiLabel("Filter by star rating")}
      >
        {STAR_FILTERS.map((star) => (
          <Button
            key={star}
            size="sm"
            variant={view.score === star ? "default" : "outline"}
            aria-pressed={view.score === star}
            onClick={() => onScore(view.score === star ? null : star)}
          >
            {star}
            <span aria-hidden>{"★"}</span>
          </Button>
        ))}
      </div>
      <Suspense fallback={null}>
        <VersionSelect
          id={id}
          country={view.country}
          version={view.version}
          onChange={onVersion}
        />
      </Suspense>
      <SinceSelect since={view.since} onChange={onSince} />
      <ReplyStateSelect id={id} view={view} onChange={onReplyState} />
      <Select
        value={view.sort}
        onValueChange={(next) =>
          onSort(literalOf(REVIEW_SORTS, next) ?? "newest")
        }
      >
        <SelectTrigger
          className="w-[140px]"
          aria-label={uiLabel("Sort reviews")}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SORT_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <UiText message={option.label} />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <SearchInput
        label={uiLabel("Search reviews")}
        value={query}
        onSearch={onQuery}
      />
      <ReplyGuidelinesDialog id={id} />
      <ExportReviewsButton id={id} view={view} query={query} />
    </div>
  );
}
