import { ChartSkeleton } from "@/components/charts/ChartStates";
import { RATING_GROWTH_CHART_HEIGHT } from "@/components/charts/theme";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function GrowthSkeleton() {
  return (
    <Card aria-busy="true">
      <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-20" />
        ))}
      </CardContent>
      <CardContent>
        <ChartSkeleton height={RATING_GROWTH_CHART_HEIGHT} />
      </CardContent>
    </Card>
  );
}
