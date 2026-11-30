"use client";

import { useLocale } from "@/lib/i18n";
import { cn } from "@open-lms/ui";

/**
 * Toggles the UI language between Bangla (`bn`) and English (`en`).
 */
export function LocaleToggle({ className }: { className?: string }) {
  const { locale, setLocale } = useLocale();

  return (
    <div
      role="group"
      aria-label="Language"
      className={cn(
        "inline-flex h-[42px] items-center rounded-full border border-ink/20 bg-ground-2 p-1 text-[12px] font-bold",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setLocale("bn")}
        aria-pressed={locale === "bn"}
        className={cn(
          "rounded-full px-2.5 py-1 transition-colors",
          locale === "bn"
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        বাং
      </button>
      <button
        type="button"
        onClick={() => setLocale("en")}
        aria-pressed={locale === "en"}
        className={cn(
          "rounded-full px-2.5 py-1 transition-colors",
          locale === "en"
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        EN
      </button>
    </div>
  );
}
