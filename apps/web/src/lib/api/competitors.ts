import type {
  CompetitorAddRequest,
  CompetitorAnalysis,
  CompetitorDiscovery,
  CompetitorItem,
  CompetitorSuggestions,
} from "@asobeast/shared";
import { apiFetch, withQuery } from "./client";

export function getCompetitors(
  appId: string,
  country?: string,
): Promise<CompetitorItem[]> {
  const params = new URLSearchParams();
  if (country) params.set("country", country);
  return apiFetch<CompetitorItem[]>(
    withQuery(`/apps/${appId}/competitors`, params),
  );
}

export function addCompetitor(
  appId: string,
  url: string,
  country?: string,
): Promise<CompetitorItem> {
  return apiFetch<CompetitorItem>(`/apps/${appId}/competitors`, {
    method: "POST",
    body: JSON.stringify({ url, country } satisfies CompetitorAddRequest),
  });
}

export function changeCompetitorMarket(
  appId: string,
  competitorId: string,
  country: string,
  action: "add" | "remove",
): Promise<void> {
  return apiFetch<void>(
    withQuery(
      `/apps/${encodeURIComponent(appId)}/competitors/${encodeURIComponent(competitorId)}/markets`,
      new URLSearchParams({ country }),
    ),
    { method: action === "add" ? "POST" : "DELETE" },
  );
}

export function removeCompetitor(
  appId: string,
  competitorId: string,
): Promise<void> {
  return apiFetch<void>(`/apps/${appId}/competitors/${competitorId}`, {
    method: "DELETE",
  });
}

export function getCompetitorDiscovery(
  appId: string,
  days?: number,
): Promise<CompetitorDiscovery> {
  const query = days !== undefined ? `?days=${days}` : "";
  return apiFetch<CompetitorDiscovery>(
    `/apps/${appId}/competitors/discovery${query}`,
  );
}

export function getCompetitorSuggestions(
  appId: string,
): Promise<CompetitorSuggestions> {
  return apiFetch<CompetitorSuggestions>(
    `/apps/${appId}/competitors/suggestions`,
  );
}

export function getCompetitorAnalysis(
  appId: string,
): Promise<CompetitorAnalysis> {
  return apiFetch<CompetitorAnalysis>(`/apps/${appId}/competitors/analysis`);
}
