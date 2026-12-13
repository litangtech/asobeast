import { UiText, useUiLanguage } from "@/components/language/UiLanguage";
import type { Store, StoreFunnelCounts } from "@asobeast/shared";
import { InfoTip } from "@/components/ui/info-tip";
import { formatConversion, formatCount, type FunnelTile } from "@/lib/funnel";

export const STORE_FUNNEL_GUIDE =
  "https://docs.asobeast.com/guides/store-funnel";

const HELP: Record<Store, { source: string; detail: string }> = {
  APP_STORE: {
    source:
      "AsoBeast reads the App Store Discovery and Engagement report from App Store Connect.",
    detail:
      "Apple can take up to three days to finalize a day’s data. Privacy protections can affect small counts.",
  },
  GOOGLE_PLAY: {
    source:
      "AsoBeast reads the monthly store performance files from Google Play Console.",
    detail:
      "A market reads the country file and All markets the traffic source file, so the two split sources differently. Google posts a day three to seven days later and changed how it counts visitors and acquisitions on July 10, 2026, so compare periods on the same side of that date.",
  },
};

function ConversionCalculation({
  store,
  counts,
}: {
  store: Store;
  counts: StoreFunnelCounts | null;
}) {
  const denominator =
    store === "APP_STORE" ? counts?.uniqueImpressions : counts?.pageViews;
  if (!counts || !denominator || counts.conversion === null) {
    return (
      <p className="text-muted-foreground">
        <UiText message="A dash means the data is missing or the denominator is zero." />
      </p>
    );
  }
  return (
    <p className="numeric rounded-md bg-muted px-2 py-1.5 font-mono">
      {formatCount(counts.gets)} ÷ {formatCount(denominator)} ≈{" "}
      {formatConversion(counts.conversion)}
    </p>
  );
}

export function FunnelMetricHelp({
  store,
  tile,
  counts,
}: {
  store: Store;
  tile: FunnelTile;
  counts: StoreFunnelCounts | null;
}) {
  const { text } = useUiLanguage();
  return (
    <InfoTip
      label={text("How to read {0}", [text(tile.label)])}
      title={tile.label}
      summary={tile.explanation}
    >
      {tile.metric === "conversion" && (
        <ConversionCalculation store={store} counts={counts} />
      )}
      <p className="text-caption text-muted-foreground">
        <UiText message={HELP[store].source} />
      </p>
    </InfoTip>
  );
}

export function FunnelHelp({ store }: { store: Store }) {
  const help = HELP[store];
  return (
    <InfoTip
      label="About the store funnel"
      title="Store funnel"
      summary={help.source}
    >
      <p className="text-muted-foreground">
        <UiText message="The main figures cover 28 days. The 7d and 28d percentages compare each period with the same number of days immediately before it." />
      </p>
      <p className="text-muted-foreground">
        <UiText message={help.detail} />
      </p>
      <a
        href={STORE_FUNNEL_GUIDE}
        target="_blank"
        rel="noreferrer"
        className="font-medium text-foreground underline decoration-primary underline-offset-4 hover:decoration-2"
      >
        <UiText message="Read how the numbers are read" />
      </a>
    </InfoTip>
  );
}
