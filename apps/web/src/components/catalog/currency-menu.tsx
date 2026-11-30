"use client";

import { ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger, cn } from "@open-lms/ui";
import { useDisplayCurrency } from "@/lib/currency";
import { intlLocale, pick, useLocale, type Locale } from "@/lib/i18n";

function currencyName(code: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames(intlLocale(locale), { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** The display currency picker. Hidden unless the academy sells in more than one currency. */
export function CurrencyMenu({ className }: { className?: string }) {
  const { currency, currencies, setCurrency } = useDisplayCurrency();
  const { locale } = useLocale();
  if (currencies.length < 2 || !currency) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn("inline-flex h-10 items-center gap-1 rounded-md px-2 text-[14px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground", className)}
          aria-label={pick(
            locale,
            `মূল্য ${currencyName(currency, locale)} মুদ্রায় দেখানো হচ্ছে। মুদ্রা পরিবর্তন করুন`,
            `Prices in ${currencyName(currency, locale)}. Change currency`,
          )}
          data-testid="currency-menu"
        >
          {currency}
          <ChevronDown className="size-4" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{pick(locale, "যে মুদ্রায় মূল্য দেখবেন", "Show prices in")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={currency} onValueChange={setCurrency}>
          {currencies.map((c) => (
            <DropdownMenuRadioItem key={c} value={c} data-testid={`currency-${c}`}>
              <span className="font-semibold tabular-nums">{c}</span>
              <span className="text-muted-foreground">{currencyName(c, locale)}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
