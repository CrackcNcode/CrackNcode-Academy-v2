"use client";

import { useEffect, useState, type ReactNode } from "react";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isApiError } from "@open-lms/api-client";
import { Toaster, TooltipProvider, toast } from "@open-lms/ui";
import { AuthProvider } from "./auth";
import { LocaleProvider, type Locale } from "./i18n";
import { errorMessage, isQuietError } from "./errors";
import { applyTheme, useTheme } from "./stores/theme";
import { useAcademyMeta } from "./meta";
import { ImpersonationBanner } from "@/components/shell/impersonation-banner";

export function makeQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        // Background refetch failures of data already on screen: tell the person once.
        if (query.state.data !== undefined && !isQuietError(error) && query.meta?.silent !== true) {
          toast.error({ title: errorMessage(error) });
        }
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _vars, _ctx, mutation) => {
        if (mutation.meta?.silent === true) return;
        if (isApiError(error) && error.status === 401) return;
        toast.error({ title: errorMessage(error) });
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Media URLs inside responses are signed and expire; do not keep stale data around for long.
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (count, error) => {
          if (isApiError(error) && error.status > 0 && error.status < 500) return false;
          return count < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}

function ThemeHydrator() {
  const pref = useTheme((s) => s.pref);
  const hydrate = useTheme((s) => s.hydrate);
  useEffect(() => hydrate(), [hydrate]);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;
    const onChange = () => {
      if (pref === "system") applyTheme("system");
    };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, [pref]);
  return null;
}

function FaviconSync() {
  const faviconUrl = useAcademyMeta().data?.faviconUrl ?? null;
  useEffect(() => {
    const href = faviconUrl || "/brand/crackncode-symbol.png";
    const rels = ["icon", "shortcut icon", "apple-touch-icon"];
    for (const rel of rels) {
      let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!link) {
        link = document.createElement("link");
        link.rel = rel;
        document.head.appendChild(link);
      }
      if (link.href !== new URL(href, window.location.origin).href) {
        link.href = href;
      }
    }
  }, [faviconUrl]);
  return null;
}

export function Providers({
  children,
  initialLocale = "bn",
}: {
  children: ReactNode;
  initialLocale?: Locale;
}) {
  const [client] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={400}>
        <LocaleProvider initialLocale={initialLocale}>
          <AuthProvider>
            <ImpersonationBanner />
            {children}
          </AuthProvider>
        </LocaleProvider>
        <ThemeHydrator />
        <FaviconSync />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: { silent?: boolean };
    mutationMeta: { silent?: boolean };
  }
}
