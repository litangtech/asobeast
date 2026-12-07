"use client";

import { useQueryStates } from "nuqs";
import { DEFAULT_COUNTRY } from "@asobeast/shared";
import { UiText } from "@/components/language/UiLanguage";
import { countryParser, localizationParser } from "@/lib/search-params";
import { ProductPerspective, type ProductIdentity } from "./ProductPerspective";

const parsers = {
  country: countryParser.withDefault(DEFAULT_COUNTRY),
  localization: localizationParser,
};

export function ProductPerspectivePage({
  product,
}: {
  product: ProductIdentity;
}) {
  const [selection, setSelection] = useQueryStates(parsers);
  return (
    <div className="page-wide mx-auto flex w-full max-w-4xl flex-col gap-6">
      <h1 className="text-xl font-semibold">
        <UiText message="Product perspective" />
      </h1>
      <ProductPerspective
        product={product}
        selection={selection}
        onChange={(next) => void setSelection(next)}
      />
    </div>
  );
}
