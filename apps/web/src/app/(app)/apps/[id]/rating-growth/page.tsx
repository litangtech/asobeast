import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { notFound } from "next/navigation";
import { addUtcDays, utcDayOf } from "@asobeast/shared";
import { GrowthPage } from "@/components/rating-growth/GrowthPage";
import { appDetailOptions } from "@/lib/queries";
import { getQueryClient } from "@/lib/get-query-client";

export default async function RatingGrowthPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const client = getQueryClient();
  const app = await client.fetchQuery(appDetailOptions(id));
  if (app.store !== "APP_STORE" || app.isCompetitor) notFound();

  return (
    <HydrationBoundary state={dehydrate(client)}>
      <GrowthPage
        key={id}
        appId={id}
        yesterday={addUtcDays(utcDayOf(new Date()), -1)}
      />
    </HydrationBoundary>
  );
}
