"use client";

import { useRef, useState } from "react";
import {
  APP_STORE_STOREFRONTS,
  GOOGLE_PLAY_STOREFRONTS,
  type Store,
} from "@asobeast/shared";
import { ChevronsUpDown } from "lucide-react";
import { useUiLanguage } from "@/components/language/UiLanguage";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { uiCountry } from "@/lib/ui-formats";

export function SearchableMarketSelect({
  store,
  value,
  onChange,
  label,
}: {
  store: Store;
  value: string;
  onChange: (country: string) => void;
  label: string;
}) {
  const { language, text } = useUiLanguage();
  const [open, setOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const markets =
    store === "APP_STORE" ? APP_STORE_STOREFRONTS : GOOGLE_PLAY_STOREFRONTS;
  const searchLabel = text("Search by market name or code");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          variant="outline"
          className="w-fit max-w-full justify-between"
        >
          <span className="truncate">
            {value ? uiCountry(language, value) : label}
          </span>
          <ChevronsUpDown aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        className="w-72 max-w-[calc(100vw-2rem)] p-0"
        align="start"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          search.current?.focus();
        }}
      >
        <Command label={searchLabel}>
          <CommandInput
            ref={search}
            aria-label={searchLabel}
            placeholder={searchLabel}
          />
          <CommandList className="max-h-[min(18rem,calc(var(--radix-popover-content-available-height)-3rem))]">
            <CommandEmpty>{text("No matching markets")}</CommandEmpty>
            {markets.map((market) => {
              const name = uiCountry(language, market);
              return (
                <CommandItem
                  key={market}
                  value={market}
                  keywords={[
                    name,
                    uiCountry("en", market),
                    uiCountry("zh-CN", market),
                  ]}
                  data-checked={value === market}
                  onSelect={() => {
                    setOpen(false);
                    if (value !== market) onChange(market);
                  }}
                >
                  <span className="w-7 shrink-0 font-mono text-xs text-muted-foreground">
                    {market.toUpperCase()}
                  </span>
                  <span>{name}</span>
                </CommandItem>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
