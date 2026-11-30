import type {
  RatingGrowthEvent,
  RatingGrowthCorrelation,
  RatingGrowthRange,
  RatingGrowthLag,
  RatingGrowthEventInput,
  RatingGrowthQuery,
  RatingGrowthRefresh,
  RatingGrowthReport,
} from "@asobeast/shared";
import { apiFetch } from "./client";

const base = (appId: string) =>
  `/apps/${encodeURIComponent(appId)}/rating-growth`;

export function getRatingGrowth(
  appId: string,
  query: RatingGrowthQuery,
): Promise<RatingGrowthReport> {
  const params = new URLSearchParams({
    country: query.country,
    from: query.from,
    to: query.to,
  });
  if (query.window) params.set("window", String(query.window));
  if (query.align) params.set("align", "true");
  if (query.competitorIds)
    params.set("competitorIds", query.competitorIds.join(","));
  return apiFetch<RatingGrowthReport>(`${base(appId)}?${params}`);
}

export function queueRatingGrowth(
  appId: string,
  country: string,
): Promise<RatingGrowthRefresh> {
  return apiFetch<RatingGrowthRefresh>(`${base(appId)}/refresh`, {
    method: "POST",
    body: JSON.stringify({ country }),
  });
}

export function changeGrowthCompetitor(
  appId: string,
  country: string,
  competitorId: string,
  action: "add" | "pause" | "resume" | "remove",
): Promise<void> {
  return apiFetch<void>(
    `${base(appId)}/competitors/${encodeURIComponent(competitorId)}?${new URLSearchParams({ country })}`,
    {
      method:
        action === "add" ? "POST" : action === "remove" ? "DELETE" : "PATCH",
      body:
        action === "pause" || action === "resume"
          ? JSON.stringify({ active: action === "resume" })
          : undefined,
    },
  );
}

export function saveGrowthEvent(
  appId: string,
  input: RatingGrowthEventInput,
  eventId?: string,
): Promise<RatingGrowthEvent> {
  return apiFetch<RatingGrowthEvent>(
    `${base(appId)}/events${eventId ? `/${encodeURIComponent(eventId)}` : ""}`,
    {
      method: eventId ? "PATCH" : "POST",
      body: JSON.stringify(input),
    },
  );
}

export function deleteGrowthEvent(
  appId: string,
  eventId: string,
): Promise<void> {
  return apiFetch<void>(
    `${base(appId)}/events/${encodeURIComponent(eventId)}`,
    {
      method: "DELETE",
    },
  );
}

export function getRatingGrowthCorrelation(
  appId: string,
  query: RatingGrowthRange,
  country: string,
  keywordId: string,
  lag: RatingGrowthLag,
): Promise<RatingGrowthCorrelation> {
  const params = new URLSearchParams({
    ...query,
    country,
    keywordId,
    lag: String(lag),
  });
  return apiFetch<RatingGrowthCorrelation>(
    `${base(appId)}/correlation?${params}`,
  );
}
