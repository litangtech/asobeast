"use client";

import { useUiLanguage } from "@/components/language/UiLanguage";
import { MarketPills } from "@/components/layout/MarketPills";
import { offersMarkets } from "@/lib/market";
import { useMarket } from "./use-market";

export function ListingMarketPills({ id }: { id: string }) {
  const { text } = useUiLanguage();
  const { market, home, markets, select } = useMarket(id);
  if (!offersMarkets(markets)) return null;

  const label = text("Listing market");
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 print:hidden">
      <span className="text-sm font-medium">{label}</span>
      <MarketPills
        markets={markets}
        value={market}
        ariaLabel={label}
        onChange={(next) => {
          if (next && next !== market) select(next === home ? null : next);
        }}
      />
    </div>
  );
}
