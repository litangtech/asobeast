import { Suspense } from "react";
import { notFound } from "next/navigation";
import { parseStoreUrl } from "@asobeast/shared";
import { ProductPerspectivePage } from "@/components/products/ProductPerspectivePage";
import { Skeleton } from "@/components/ui/skeleton";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ store: string; storeAppId: string }>;
}) {
  const { store, storeAppId } = await params;
  const identity = (() => {
    try {
      return parseStoreUrl(storeAppId);
    } catch {
      notFound();
    }
  })();
  if (identity.store !== store || identity.storeAppId !== storeAppId)
    notFound();

  return (
    <Suspense fallback={<Skeleton className="h-60 w-full" />}>
      <ProductPerspectivePage product={identity} />
    </Suspense>
  );
}
