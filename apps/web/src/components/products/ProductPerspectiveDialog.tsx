"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { PanelsTopLeft } from "lucide-react";
import { useUiLanguage } from "@/components/language/UiLanguage";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  perspectiveHref,
  ProductPerspective,
  type PerspectiveSelection,
  type ProductIdentity,
} from "./ProductPerspective";

export function ProductPerspectiveDialog({
  product,
  country,
  title,
  trigger,
}: {
  product: ProductIdentity;
  country: string;
  title: string;
  trigger?: ReactNode;
}) {
  const { text } = useUiLanguage();
  const [selected, select] = useState<PerspectiveSelection | null>(null);
  const selection = selected ?? { country, localization: null };
  const linkSelection = { ...selection, country: selection.country || country };
  const label = text("View product metadata for {0}", [title]);

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) select(null);
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button
            variant="ghost"
            size="icon-sm"
            title={label}
            aria-label={label}
          >
            <PanelsTopLeft aria-hidden />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent size="lg" className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{text("Product perspective")}</DialogTitle>
          <DialogDescription>{title}</DialogDescription>
          <Link
            href={perspectiveHref(product, linkSelection)}
            className="w-fit text-sm underline underline-offset-4"
          >
            {text("Open full page")}
          </Link>
        </DialogHeader>
        <DialogBody>
          <ProductPerspective
            product={product}
            selection={selection}
            onChange={select}
          />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
