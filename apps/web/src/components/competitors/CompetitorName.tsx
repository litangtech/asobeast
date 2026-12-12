import type { CompetitorItem } from "@asobeast/shared";
import { ProductPerspectiveDialog } from "@/components/products/ProductPerspectiveDialog";

export function CompetitorName({
  name,
  competitor: { store, storeAppId },
  country,
}: {
  name: string;
  competitor: Pick<CompetitorItem, "store" | "storeAppId">;
  country: string;
}) {
  if (!storeAppId) return <span className="truncate font-medium">{name}</span>;

  return (
    <ProductPerspectiveDialog
      product={{ store, storeAppId }}
      country={country}
      title={name}
      trigger={
        <button
          type="button"
          className="w-fit max-w-full cursor-pointer truncate text-left font-medium underline-offset-4 hover:underline focus-visible:underline after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {name}
        </button>
      }
    />
  );
}
