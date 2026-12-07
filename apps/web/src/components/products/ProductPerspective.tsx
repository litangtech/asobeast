"use client";

import { useQuery } from "@tanstack/react-query";
import {
  APP_STORE_LOCALIZATIONS,
  isAppStoreLocalization,
  isStorefront,
  keywordFieldLocalizations,
  type AppStoreLocalization,
  type ProductListing,
  type Store,
} from "@asobeast/shared";
import { AppIcon } from "@/components/AppIcon";
import { SearchableMarketSelect } from "@/components/SearchableMarketSelect";
import { StoreLinkButton } from "@/components/StoreLinkButton";
import { useUiLanguage } from "@/components/language/UiLanguage";
import {
  failedRead,
  InlineQueryError,
} from "@/components/layout/InlineQueryError";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, getProductListing } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

export type ProductIdentity = { store: Store; storeAppId: string };
export type PerspectiveSelection = {
  country: string;
  localization: AppStoreLocalization | null;
};

const DEFAULT_LANGUAGE = "default";

export function perspectiveHref(
  { store, storeAppId }: ProductIdentity,
  { country, localization }: PerspectiveSelection,
): string {
  const params = new URLSearchParams({ country });
  if (localization) params.set("localization", localization);
  return `/products/${store}/${encodeURIComponent(storeAppId)}?${params}`;
}

function ProductMetadata({
  listing,
  store,
  storeAppId,
}: {
  listing: ProductListing;
  store: Store;
  storeAppId: string;
}) {
  const { text } = useUiLanguage();
  const fields = [
    [
      store === "APP_STORE" ? "Subtitle" : "Short description",
      store === "APP_STORE" ? listing.subtitle : listing.shortDescription,
    ],
    ["Description", listing.description],
    ["Release notes", listing.releaseNotes],
  ] as const;
  return (
    <Card className="gap-6 p-4 sm:p-6">
      <header className="flex items-start gap-3">
        <AppIcon src={listing.iconUrl} name={listing.title} size={56} />
        <div className="min-w-0 flex-1">
          <h2
            className="text-lg font-semibold wrap-anywhere"
            dir="auto"
            translate="no"
          >
            {listing.title}
          </h2>
          <p className="text-xs text-muted-foreground">
            {text(
              listing.source === "snapshot"
                ? "Captured {0}"
                : "Read from the store on {0}",
              [formatDateTime(listing.capturedAt)],
            )}
            {listing.version ? ` · v${listing.version}` : null}
          </p>
        </div>
        <StoreLinkButton
          store={store}
          storeAppId={storeAppId}
          country={listing.country}
          title={listing.title}
        />
      </header>
      <dl className="grid gap-4">
        {fields.map(([label, value]) => (
          <div key={label} className="grid gap-1.5">
            <dt className="text-sm font-medium">{text(label)}</dt>
            <dd
              className="text-sm break-words whitespace-pre-wrap"
              dir="auto"
              translate={value ? "no" : undefined}
            >
              {value || text("No text available")}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function ProductListingContent({
  product: { store, storeAppId },
  selection: { country, localization },
}: {
  product: ProductIdentity;
  selection: PerspectiveSelection;
}) {
  const { text } = useUiLanguage();
  const read = useQuery({
    queryKey: ["product-listing", store, storeAppId, country, localization],
    queryFn: () => getProductListing(store, storeAppId, country, localization),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  if (read.data) {
    return (
      <>
        {read.data.source === "store" && localization ? (
          <p className="text-xs text-muted-foreground">
            {text(
              "The store may return its default listing when the requested language is unavailable.",
            )}
          </p>
        ) : null}
        <ProductMetadata
          listing={read.data}
          store={store}
          storeAppId={storeAppId}
        />
      </>
    );
  }
  if (!failedRead(read)) {
    return (
      <div role="status" className="grid gap-3">
        <span className="sr-only">{text("Loading product metadata…")}</span>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-52 w-full" />
      </div>
    );
  }
  if (
    read.error instanceof ApiError &&
    read.error.envelope.statusCode === 404
  ) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {text("This product is unavailable in the selected storefront.")}
      </p>
    );
  }
  return (
    <InlineQueryError
      message={text("Could not load product metadata")}
      read={read}
    />
  );
}

export function ProductPerspective({
  product,
  selection,
  onChange,
}: {
  product: ProductIdentity;
  selection: PerspectiveSelection;
  onChange: (value: PerspectiveSelection) => void;
}) {
  const { text } = useUiLanguage();
  const { store } = product;
  const { country } = selection;
  const validMarket = isStorefront(store, country);
  const languages =
    store === "APP_STORE" && validMarket
      ? keywordFieldLocalizations(country)
      : [];
  const localization =
    selection.localization && languages.includes(selection.localization)
      ? selection.localization
      : null;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <SearchableMarketSelect
          store={store}
          value={validMarket ? country : ""}
          label={text("Listing market")}
          onChange={(next) => onChange({ country: next, localization: null })}
        />
        {languages.length ? (
          <Select
            value={localization ?? DEFAULT_LANGUAGE}
            onValueChange={(next) =>
              onChange({
                country,
                localization: isAppStoreLocalization(next) ? next : null,
              })
            }
          >
            <SelectTrigger
              aria-label={text("Listing language")}
              className="w-[220px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={DEFAULT_LANGUAGE}>
                {text("Storefront default")}
              </SelectItem>
              {languages.map((language) => (
                <SelectItem key={language} value={language}>
                  {APP_STORE_LOCALIZATIONS[language]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      {validMarket ? (
        <ProductListingContent
          product={product}
          selection={{ country, localization }}
        />
      ) : null}
    </div>
  );
}
