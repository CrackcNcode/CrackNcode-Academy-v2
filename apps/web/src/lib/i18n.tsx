"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Locale = "bn" | "en";

export const LOCALE_KEY = "cn_locale";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: "en",
  setLocale: () => {},
  toggleLocale: () => {},
});

function persistLocale(next: Locale) {
  try {
    localStorage.setItem(LOCALE_KEY, next);
    document.cookie = `${LOCALE_KEY}=${next}; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
  } catch {
    // Ignore storage access errors in restricted environments.
  }
}

/**
 * Provides bilingual Bangla/English (`bn` | `en`) state persisted to localStorage and document cookie.
 */
export function LocaleProvider({
  children,
  initialLocale = "bn",
}: {
  children: ReactNode;
  initialLocale?: Locale;
}) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCALE_KEY);
      if (saved === "bn" || saved === "en") {
        setLocaleState(saved);
        persistLocale(saved);
      } else {
        persistLocale(initialLocale);
      }
    } catch {
      // Ignore storage access errors in restricted environments.
    }
  }, [initialLocale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    persistLocale(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === "bn" ? "en" : "bn");
  }, [locale, setLocale]);

  return (
    <LocaleContext.Provider value={{ locale, setLocale, toggleLocale }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}

/**
 * Reads the active locale from the DOM in non-React contexts (e.g. query error handlers).
 */
export function getActiveLocale(): Locale {
  if (typeof document !== "undefined" && document.documentElement.lang === "bn") {
    return "bn";
  }
  return "en";
}

/**
 * Selects Bangla or English copy based on the active locale.
 */
export function pick<T>(locale: Locale, bn: T, en: T): T {
  return locale === "en" ? en : bn;
}

/**
 * Returns the Intl locale tag for the active UI language.
 */
export function intlLocale(locale: Locale): string {
  return locale === "bn" ? "bn-BD" : "en-US";
}

/**
 * Formats a number using Bangla (`bn-BD`) or English (`en-US`) digits and grouping.
 */
export function formatNumber(
  value: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(intlLocale(locale), options).format(value);
}

/**
 * Formats a date using the active locale.
 */
export function formatDate(
  value: Date | string | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" },
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(intlLocale(locale), options).format(date);
}

/**
 * Formats a date and time using the active locale.
 */
export function formatDateTime(
  value: Date | string | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  },
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(intlLocale(locale), options).format(date);
}
