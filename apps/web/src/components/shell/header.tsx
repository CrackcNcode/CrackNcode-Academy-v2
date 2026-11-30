"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Megaphone,
  Menu,
  Search,
  UserRound,
  Users,
} from "lucide-react";
import {
  Button,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  Sheet,
  SheetContent,
  cn,
} from "@open-lms/ui";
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
  "/bundles": "বান্ডেল ও প্রোগ্রাম",
  "/plans": "সাবস্ক্রিপশন প্ল্যান",
  "/tuition": "টিউশন",
  "/join-our-team": "টিমে যোগ দিন",
  "/my-learning": "আমার লার্নিং",
};

/** The header's primary destinations: Plans only while one is on sale, My learning only signed in. */
export function useNavItems() {
  const { status } = useAuth();
  const plans = !!useAcademyMeta().data?.subscriptions;
  return PRIMARY_NAV.filter((n) => (!n.signedInOnly || status === "signed-in") && (!n.plans || plans));
}

function getOpportunities(locale: "bn" | "en") {
  return [
    {
      href: "/join-our-team/apply?type=TUTOR",
      title: pick(locale, "টিউটর হোন", "Become a Tutor"),
      desc: pick(locale, "শিক্ষার্থীদের পড়ান ও টিউশন থেকে আয় করুন", "Teach students & earn from tuition"),
      icon: GraduationCap,
      tone: "bg-[#F20D18]/10 text-[#F20D18]",
    },
    {
      href: "/join-our-team/apply?type=INSTRUCTOR",
      title: pick(locale, "ইন্সট্রাক্টর হোন", "Become an Instructor"),
      desc: pick(locale, "নিজের কোর্স তৈরি ও প্রকাশ করুন", "Create & sell your own courses"),
      icon: BookOpen,
      tone: "bg-[#0865EE]/10 text-[#0865EE]",
    },
    {
      href: "/join-our-team/apply?type=AFFILIATE",
      title: pick(locale, "অ্যাফিলিয়েট পার্টনার", "Affiliate Partner"),
      desc: pick(locale, "কোর্স প্রচার করে কমিশন অর্জন করুন", "Promote courses & earn commission"),
      icon: Megaphone,
      tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    },
    {
      href: "/join-our-team/apply?type=CAMPUS_AMBASSADOR",
      title: pick(locale, "ক্যাম্পাস অ্যাম্বাসেডর", "Campus Ambassador"),
      desc: pick(locale, "আপনার ক্যাম্পাসে CrackNCode-এর প্রতিনিধিত্ব করুন", "Represent CrackNCode at your campus"),
      icon: Users,
      tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    },
  ];
}

/** One search field for the whole catalog: it lands on /courses?q=. */
export function CourseSearch({
  className,
  inputClassName,
  autoFocus,
  onDone,
}: {
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
  onDone?: () => void;
}) {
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
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-subtle-foreground" aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoFocus={autoFocus}
        placeholder={pick(locale, "কোর্স খুঁজুন...", "Search courses...")}
        aria-label={pick(locale, "কোর্স খুঁজুন", "Search courses")}
        data-testid="header-search"
        className={cn(
          "h-[42px] w-full rounded-full border border-ink/20 bg-ground-2 pl-10 pr-3.5 text-sm text-foreground placeholder:text-subtle-foreground transition-colors focus-visible:border-primary focus-visible:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          inputClassName,
        )}
      />
    </form>
  );
}

export function Header() {
  const pathname = usePathname() ?? "/";
  const { status } = useAuth();
  const { locale } = useLocale();
  const items = useNavItems();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileJoinOpen, setMobileJoinOpen] = useState(false);
  const signedIn = status === "signed-in";
  const tickerItems = pick(locale, TICKER_BN, TICKER_EN);
  const opportunities = getOpportunities(locale);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <header className="sticky top-0 z-50 border-b border-ink/15 bg-background/95 backdrop-blur-md">
      <div className="overflow-hidden bg-[#090E16] text-[#FFF5F5]">
        <div className="mx-auto flex w-[94%] max-w-[1440px] items-center gap-3 py-1.5 xl:w-[92%]">
          <span
            data-testid="announcement-update-badge"
            className="update-badge-pulse shrink-0 rounded-full border border-[#ED002B]/60 bg-[#ED002B]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#ED002B]"
          >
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

      <div className="mx-auto flex h-[72px] w-[94%] max-w-[1440px] items-center justify-between gap-3 sm:h-[78px] xl:h-[90px] xl:w-[94%] xl:gap-4 2xl:w-[92%] 2xl:gap-6">
        <div className="flex shrink-0 items-center gap-3.5 2xl:gap-5">
          <Wordmark
            className="shrink-0"
            imgClassName="w-[172px] sm:w-[210px] lg:w-[225px] xl:w-[205px] 2xl:w-[245px]"
          />
          <div className="hidden h-7 w-px shrink-0 bg-border xl:block" aria-hidden />

          <nav aria-label="Primary" className="hidden h-[90px] shrink-0 items-center xl:flex xl:gap-3.5 2xl:gap-5">
            {items.map((item) => {
              const active = item.match(pathname);
              const label = locale === "bn" ? (NAV_LABELS_BN[item.href] ?? item.label) : item.label;
              if (item.href === "/join-our-team") {
                return (
                  <JoinTeamNavDropdown
                    key={item.href}
                    active={active}
                    label={label}
                    locale={locale}
                    signedIn={signedIn}
                  />
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  data-testid={`nav-${item.href.slice(1).replace(/[^a-z0-9]/gi, "-")}`}
                  className={cn(
                    "relative flex h-full items-center whitespace-nowrap rounded-md px-1 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F20D18]/40 2xl:text-[15.5px]",
                    active ? "text-[#F20D18]" : "text-foreground/85 hover:text-[#F20D18]",
                  )}
                >
                  {label}
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-x-0 bottom-0 h-[2.5px] rounded-full transition-all",
                      active ? "bg-[#F20D18]" : "bg-transparent",
                    )}
                  />
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Desktop controls (>= 1280px) */}
        <div className="hidden shrink-0 items-center justify-end gap-2 xl:flex 2xl:gap-2.5">
          <CourseSearch className="w-[165px] 2xl:w-[220px]" />
          <LocaleToggle />
          <ThemeToggle className="size-[42px]" />
          {signedIn ? (
            <>
              <NotificationsBell />
              <AvatarMenu />
            </>
          ) : status === "signed-out" ? (
            <>
              <Button
                asChild
                variant="ghost"
                className="h-[42px] whitespace-nowrap rounded-full px-4 text-[14px] font-semibold"
              >
                <Link href={`/login?next=${encodeURIComponent(pathname)}`}>
                  {pick(locale, "লগইন", "Sign in")}
                </Link>
              </Button>
              <Button
                asChild
                className="h-[42px] whitespace-nowrap rounded-full bg-[#F20D18] px-5 text-[14px] font-semibold text-white hover:bg-[#d80b15]"
              >
                <Link href="/signup">{pick(locale, "শুরু করুন", "Start learning")}</Link>
              </Button>
            </>
          ) : (
            <span className="size-[42px] animate-shimmer rounded-full bg-muted" aria-hidden />
          )}
        </div>

        {/* Mobile & Tablet menu trigger (< 1280px) */}
        <div className="flex shrink-0 items-center gap-1.5 xl:hidden">
          {signedIn ? (
            <div className="hidden items-center gap-1.5 sm:flex">
              <NotificationsBell />
              <AvatarMenu />
            </div>
          ) : null}
          <IconButton
            label={pick(locale, "নেভিগেশন মেনু খুলুন", "Open navigation menu")}
            variant="ghost"
            className="size-11 rounded-xl border border-ink/15 bg-card/80 hover:bg-muted"
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            data-testid="mobile-menu-trigger"
          >
            <Menu className="size-5" aria-hidden />
          </IconButton>
        </div>
      </div>

      {/* Mobile & Tablet Navigation Drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          id="mobile-nav-drawer"
          side="right"
          width="max-w-[380px]"
          className="p-0"
        >
          <DialogTitle className="sr-only">
            {pick(locale, "নেভিগেশন মেনু", "Navigation Menu")}
          </DialogTitle>

          <div className="flex h-[72px] shrink-0 items-center border-b border-border px-4 pr-14">
            <Wordmark imgClassName="w-[170px]" />
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
            <nav aria-label={pick(locale, "মোবাইল নেভিগেশন", "Mobile navigation")} className="space-y-1.5">
              {items.map((item) => {
                const active = item.match(pathname);
                const label = locale === "bn" ? (NAV_LABELS_BN[item.href] ?? item.label) : item.label;

                if (item.href === "/join-our-team") {
                  return (
                    <div key={item.href} className="rounded-xl border border-border/70 bg-muted/20 p-1">
                      <div className="flex items-center">
                        <Link
                          href={item.href}
                          onClick={() => setMobileOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex min-h-[44px] flex-1 items-center rounded-lg px-3 text-[15px] font-semibold transition-colors",
                            active
                              ? "bg-[#F20D18]/10 text-[#F20D18]"
                              : "text-foreground hover:bg-muted",
                          )}
                        >
                          {label}
                        </Link>
                        <button
                          type="button"
                          onClick={() => setMobileJoinOpen((v) => !v)}
                          aria-expanded={mobileJoinOpen}
                          aria-label={pick(locale, "টিমের সুযোগগুলো দেখুন", "Toggle team roles")}
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                          <ChevronDown
                            className={cn(
                              "size-4 transition-transform duration-200",
                              mobileJoinOpen && "rotate-180",
                            )}
                          />
                        </button>
                      </div>

                      {mobileJoinOpen && (
                        <div className="mt-1 space-y-1 border-t border-border/60 px-1 pt-2 pb-1">
                          <Link
                            href="/join-our-team"
                            onClick={() => setMobileOpen(false)}
                            className="flex min-h-[44px] items-center justify-between rounded-lg px-3 text-sm font-semibold text-[#F20D18] hover:bg-[#F20D18]/10"
                          >
                            <span>{pick(locale, "সব সুযোগ দেখুন", "Explore All Opportunities")}</span>
                            <ChevronRight className="size-4" />
                          </Link>
                          {opportunities.map((o) => {
                            const Icon = o.icon;
                            return (
                              <Link
                                key={o.href}
                                href={o.href}
                                onClick={() => setMobileOpen(false)}
                                className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted"
                              >
                                <span
                                  className={cn(
                                    "flex size-8 shrink-0 items-center justify-center rounded-lg",
                                    o.tone,
                                  )}
                                >
                                  <Icon className="size-4" />
                                </span>
                                <span className="truncate">{o.title}</span>
                              </Link>
                            );
                          })}
                          {signedIn && (
                            <Link
                              href="/join-our-team/my-applications"
                              onClick={() => setMobileOpen(false)}
                              className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                            >
                              {pick(locale, "আমার আবেদনসমূহ", "My Applications")}
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-[15px] font-semibold transition-colors",
                      active
                        ? "border-l-[3px] border-[#F20D18] bg-[#F20D18]/10 text-[#F20D18]"
                        : "text-foreground/90 hover:bg-muted hover:text-[#F20D18]",
                    )}
                  >
                    <span>{label}</span>
                    <ChevronRight className="size-4 opacity-50" />
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-border pt-5">
              <CourseSearch
                inputClassName="h-[44px]"
                onDone={() => setMobileOpen(false)}
              />
            </div>

            <div className="flex min-h-[52px] items-center justify-between rounded-xl border border-border bg-muted/30 px-3.5 py-2">
              <span className="text-xs font-semibold text-muted-foreground">
                {pick(locale, "ভাষা ও থিম", "Language & Theme")}
              </span>
              <div className="flex items-center gap-2">
                <LocaleToggle />
                <ThemeToggle testId="mobile-theme-toggle" className="size-[42px]" />
              </div>
            </div>

            {signedIn ? (
              <div className="space-y-2 border-t border-border pt-4">
                <Link
                  href="/notifications"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center gap-3 rounded-xl border border-border px-3.5 text-sm font-semibold hover:bg-muted"
                >
                  <Bell className="size-4 text-muted-foreground" />
                  {pick(locale, "বিজ্ঞপ্তি", "Notifications")}
                </Link>
                <Link
                  href="/account"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-[44px] items-center gap-3 rounded-xl border border-border px-3.5 text-sm font-semibold hover:bg-muted"
                >
                  <UserRound className="size-4 text-muted-foreground" />
                  {pick(locale, "আমার অ্যাকাউন্ট", "My Account")}
                </Link>
              </div>
            ) : status === "signed-out" ? (
              <div className="grid gap-2.5 border-t border-border pt-4">
                <Button
                  asChild
                  variant="outline"
                  className="h-[44px] w-full rounded-xl text-[15px] font-semibold"
                >
                  <Link
                    href={`/login?next=${encodeURIComponent(pathname)}`}
                    onClick={() => setMobileOpen(false)}
                  >
                    {pick(locale, "সাইন ইন", "Sign In")}
                  </Link>
                </Button>
                <Button
                  asChild
                  className="h-[44px] w-full rounded-xl bg-[#F20D18] text-[15px] font-semibold text-white hover:bg-[#d80b15]"
                >
                  <Link href="/signup" onClick={() => setMobileOpen(false)}>
                    {pick(locale, "শেখা শুরু করুন", "Start Learning")}
                  </Link>
                </Button>
              </div>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}

function JoinTeamNavDropdown({
  active,
  label,
  locale,
  signedIn,
}: {
  active: boolean;
  label: string;
  locale: "bn" | "en";
  signedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const opportunities = getOpportunities(locale);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <div className="relative flex h-full items-center">
        <Link
          href="/join-our-team"
          aria-current={active ? "page" : undefined}
          data-testid="nav-join-our-team"
          className={cn(
            "relative flex h-full items-center whitespace-nowrap rounded-md px-1 text-[14px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F20D18]/40 2xl:text-[15.5px]",
            active ? "text-[#F20D18]" : "text-foreground/85 hover:text-[#F20D18]",
          )}
        >
          <span>{label}</span>
          <span
            aria-hidden
            className={cn(
              "absolute inset-x-0 bottom-0 h-[2.5px] rounded-full transition-all",
              active ? "bg-[#F20D18]" : "bg-transparent",
            )}
          />
        </Link>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={pick(locale, "টিমে যোগ দিন মেনু", "Join Our Team menu")}
            className="ml-0.5 inline-flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-[#F20D18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F20D18]/40"
            data-testid="nav-join-our-team-menu"
          >
            <ChevronDown
              className={cn("size-3.5 transition-transform duration-200", open && "rotate-180")}
              aria-hidden
            />
          </button>
        </DropdownMenuTrigger>
      </div>
      <DropdownMenuContent align="start" sideOffset={8} className="z-50 w-[330px] rounded-2xl p-2 shadow-xl">
        <DropdownMenuItem asChild className="rounded-xl px-3 py-2 font-semibold text-[#F20D18]">
          <Link
            href="/join-our-team"
            onClick={() => setOpen(false)}
            className="flex w-full items-center justify-between"
          >
            <span>{pick(locale, "সব সুযোগ দেখুন", "Explore All Opportunities")}</span>
            <ChevronRight className="size-4" />
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {opportunities.map((o) => {
          const Icon = o.icon;
          return (
            <DropdownMenuItem key={o.href} asChild className="rounded-xl p-2.5">
              <Link
                href={o.href}
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-3"
              >
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", o.tone)}>
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-foreground">{o.title}</span>
                  <span className="block truncate text-[11.5px] text-muted-foreground">{o.desc}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </DropdownMenuItem>
          );
        })}
        {signedIn ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild className="rounded-xl px-3 py-2 text-[13px] font-medium">
              <Link href="/join-our-team/my-applications" onClick={() => setOpen(false)}>
                {pick(locale, "আমার আবেদনসমূহ", "My Applications")}
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
