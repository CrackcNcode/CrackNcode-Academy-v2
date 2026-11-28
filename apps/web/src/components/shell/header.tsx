"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTitle, IconButton, cn } from "@open-lms/ui";
import { useAuth } from "@/lib/auth";
import { pick, useLocale } from "@/lib/i18n";
import { useAcademyMeta } from "@/lib/meta";
import { Wordmark } from "@/components/common/wordmark";
import { AvatarMenu } from "./avatar-menu";
import { LocaleToggle } from "./locale-toggle";
import { NotificationsBell } from "./notifications-bell";
import { PRIMARY_NAV } from "./nav-items";
import { ThemeToggle } from "./theme-toggle";

const TICKER_BN = [
  "নতুন ব্যাচ শুরু হচ্ছে — ফুল-স্ট্যাক ও AI কোর্সে এনরোলমেন্ট চলছে",
  "লাইভ প্রজেক্ট, কোড রিভিউ ও ভেরিফায়েড সার্টিফিকেট",
  "সব কোর্সে লাইফটাইম অ্যাক্সেস ও বাংলায় সহজ ব্যাখ্যা",
  "bKash, Nagad, Rocket ও কার্ডে সহজ পেমেন্ট",
];

const TICKER_EN = [
  "New batch enrolling now — Full-Stack, AI & Practical Engineering",
  "Hands-on projects, code reviews, and verified certificates",
  "Lifetime course access with clear Bangla & English instruction",
  "Pay easily with bKash, Nagad, Rocket, or Cards",
];

const NAV_LABELS_BN: Record<string, string> = {
  "/courses": "সব কোর্স",
  "/bundles": "বান্ডেল ও পাথ",
  "/plans": "মেম্বারশিপ",
  "/my-learning": "আমার লার্নিং",
};

/** The header's primary destinations: Plans only while one is on sale, My learning only signed in. */
export function useNavItems() {
  const { status } = useAuth();
  const plans = !!useAcademyMeta().data?.subscriptions;
  return PRIMARY_NAV.filter((n) => (!n.signedInOnly || status === "signed-in") && (!n.plans || plans));
}

/** One search field for the whole catalog: it lands on /courses?q=. */
export function CourseSearch({ className, autoFocus, onDone }: { className?: string; autoFocus?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const { locale } = useLocale();
  const [q, setQ] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/courses?q=${encodeURIComponent(term)}` : "/courses");
    onDone?.();
  };
  return (
    <form role="search" onSubmit={submit} className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle-foreground" aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus={autoFocus}
        placeholder={pick(locale, "কোর্স খুঁজুন...", "Search courses...")}
        aria-label={pick(locale, "কোর্স খুঁজুন", "Search courses")}
        data-testid="header-search"
        className="h-9 w-full rounded-full border border-ink/20 bg-ground-2 pl-9 pr-3 text-sm text-foreground placeholder:text-subtle-foreground focus-visible:border-primary focus-visible:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </form>
  );
}

export function Header() {
  const pathname = usePathname() ?? "/";
  const { status } = useAuth();
  const { locale } = useLocale();
  const items = useNavItems();
  const [searchOpen, setSearchOpen] = useState(false);
  const signedIn = status === "signed-in";
  const tickerItems = pick(locale, TICKER_BN, TICKER_EN);

  return (
    <header className="sticky top-0 z-50 border-b border-ink/20 bg-background/95 backdrop-blur-md">
      <div className="overflow-hidden bg-[#090E16] text-[#FFF5F5]">
        <div className="mx-auto flex max-w-[1280px] items-center gap-3 px-4 py-1.5 sm:px-6">
          <span className="shrink-0 rounded-full border border-[#ED002B]/60 bg-[#ED002B]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#ED002B]">
            {pick(locale, "আপডেট", "Update")}
          </span>
          <div className="relative flex-1 overflow-hidden">
            <div className="ticker-track items-center gap-10 text-[12px] text-[#FFF5F5]/85">
              {[...tickerItems, ...tickerItems].map((text, i) => (
                <span key={i} className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ED002B]" />
                  {text}
                </span>
              ))}
            </div>
          </div>
          <Link
            href="/courses"
            className="hidden shrink-0 text-[11px] font-semibold text-[#ED002B] hover:underline sm:block"
          >
            {pick(locale, "কোর্স দেখুন →", "Explore →")}
          </Link>
        </div>
      </div>

      <div className="mx-auto flex h-[64px] max-w-[1280px] items-center gap-2 px-3 sm:h-[68px] sm:gap-3 sm:px-6">
        <Wordmark className="shrink-0" textClassName="hidden md:inline" />
        <div className="hidden h-6 w-px bg-border lg:block" />

        <nav aria-label="Primary" className="hidden items-center gap-5 md:flex">
          {items.map((item) => {
            const active = item.match(pathname);
            const label = locale === "bn" ? (NAV_LABELS_BN[item.href] ?? item.label) : item.label;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                data-testid={`nav-${item.href.slice(1).replace(/[^a-z0-9]/gi, "-")}`}
                className={cn(
                  "relative py-2 text-[14px] font-semibold transition-colors",
                  active ? "text-primary" : "text-foreground/80 hover:text-primary",
                )}
              >
                {label}
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-x-0 -bottom-[14px] h-[2.5px] rounded-full transition-all",
                    active ? "bg-primary" : "bg-transparent",
                  )}
                />
              </Link>
            );
          })}
        </nav>

        <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-2">
          <CourseSearch className="hidden w-full max-w-[260px] lg:block" />
          <IconButton
            label={pick(locale, "কোর্স খুঁজুন", "Search courses")}
            variant="ghost"
            size="md"
            className="lg:hidden"
            onClick={() => setSearchOpen(true)}
          >
            <Search />
          </IconButton>
          <LocaleToggle />
          <ThemeToggle />
          {signedIn ? (
            <>
              <NotificationsBell />
              <AvatarMenu />
            </>
          ) : status === "signed-out" ? (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
                  {pick(locale, "লগইন", "Sign in")}
                </Link>
              </Button>
              <Button asChild size="sm" className="rounded-full font-semibold">
                <Link href="/signup">{pick(locale, "শুরু করুন", "Start learning")}</Link>
              </Button>
            </>
          ) : (
            <span className="size-9 animate-shimmer rounded-full bg-muted" aria-hidden />
          )}
        </div>
      </div>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="top-4 translate-y-0 p-4" hideClose>
          <DialogTitle className="sr-only">{pick(locale, "কোর্স খুঁজুন", "Search courses")}</DialogTitle>
          <CourseSearch autoFocus onDone={() => setSearchOpen(false)} />
        </DialogContent>
      </Dialog>
    </header>
  );
}
