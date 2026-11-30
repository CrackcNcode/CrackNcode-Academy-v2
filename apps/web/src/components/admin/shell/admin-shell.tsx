"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { isApiError } from "@open-lms/api-client";
import { DialogTitle, IconButton, Sheet, SheetContent, Skeleton, Tooltip, cn } from "@open-lms/ui";
import type { AdminSession } from "@open-lms/types";
import { useProductName } from "@/lib/meta";
import { pick, useLocale, type Locale } from "@/lib/i18n";
import { RequireAuth } from "@/components/common/require-auth";
import { ErrorState } from "@/components/common/states";
import { LogoMark } from "@/components/common/wordmark";
import { AvatarMenu } from "@/components/shell/avatar-menu";
import { LocaleToggle } from "@/components/shell/locale-toggle";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { ForbiddenArea } from "./forbidden";
import { activeNavHref, areaForPath, consoleTitle, visibleNav, type AdminNavGroup } from "./nav";
import { AdminSessionProvider, useAdminSessionQuery } from "./session";

const GROUP_BN: Record<string, string> = {
  Teaching: "শিক্ষাদান",
  Learners: "শিক্ষার্থী",
  Commerce: "বাণিজ্য",
  "Organization & Tasks": "প্রতিষ্ঠান ও কাজ",
  Academy: "একাডেমি",
};

const NAV_BN: Record<string, string> = {
  Overview: "সারসংক্ষেপ",
  Courses: "কোর্সসমূহ",
  Categories: "ক্যাটাগরি",
  Grading: "মূল্যায়ন",
  Learners: "শিক্ষার্থীগণ",
  Certificates: "সার্টিফিকেট",
  Moderation: "মডারেশন",
  Orders: "অর্ডারসমূহ",
  "Plans and bundles": "প্ল্যান ও বান্ডেল",
  Coupons: "কুপন",
  "User Management": "ব্যবহারকারী পরিচালনা",
  "Role Management": "রোল পরিচালনা",
  "Permission Management": "অনুমতি পরিচালনা",
  "Employee Management": "কর্মী পরিচালনা",
  "Department Management": "বিভাগ পরিচালনা",
  "Task Management": "কাজ পরিচালনা",
  Staff: "স্টাফ",
  "Video Security": "ভিডিও নিরাপত্তা",
  "Security & Settings": "নিরাপত্তা ও সেটিংস",
  "Activity Logs": "কার্যক্রম লগ",
  "Recruitment & Applications": "নিয়োগ ও আবেদন",
  Applications: "আবেদনসমূহ",
  "Application Settings": "আবেদন সেটিংস",
  "Tuition Marketplace": "টিউশন মার্কেটপ্লেস",
};

function consoleTitleLocalized(role: AdminSession["role"], locale: Locale): string {
  if (locale === "bn") return role === "INSTRUCTOR" ? "ইন্সট্রাক্টর" : "অ্যাডমিন";
  return consoleTitle(role);
}

const COLLAPSE_KEY = "lms.admin.sidebar";

/** The /admin frame: permission-filtered sidebar (icons on md, a sheet on phones), top bar, content. */
export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <ShellInner>{children}</ShellInner>
    </RequireAuth>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const q = useAdminSessionQuery();
  const { locale } = useLocale();
  if (q.isPending) return <ShellSkeleton />;
  if (q.isError) {
    if (isApiError(q.error) && q.error.status === 403)
      return (
        <ForbiddenArea
          title={pick(locale, "আপনার অ্যাক্সেস নেই", "You do not have access")}
          description={pick(
            locale,
            "একাডেমির এই অংশটি ইন্সট্রাক্টর এবং স্টাফদের জন্য। আপনার কোর্সগুলো আমার শেখায় অপেক্ষা করছে।",
            "This part of the academy is for instructors and staff. Your courses are waiting in My learning.",
          )}
          homeHref="/my-learning"
          homeLabel={pick(locale, "আমার শেখায় যান", "Go to My learning")}
        />
      );
    return (
      <div className="py-16">
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      </div>
    );
  }
  return (
    <AdminSessionProvider session={q.data}>
      <Frame session={q.data}>{children}</Frame>
    </AdminSessionProvider>
  );
}

function Frame({ session, children }: { session: AdminSession; children: ReactNode }) {
  const pathname = usePathname() ?? "/admin";
  const { locale } = useLocale();
  const groups = visibleNav(session);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      /* storage blocked: start expanded */
    }
  }, []);
  useEffect(() => setMobileOpen(false), [pathname]);
  const toggle = () =>
    setCollapsed((c) => {
      try {
        window.localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !c;
    });
  const area = areaForPath(pathname);
  const allowed = !area || session.permissions[area];

  return (
    <div className="flex min-h-dvh bg-background">
      <a href="#admin-main" className="sr-only z-[100] rounded-md bg-card px-3 py-2 font-semibold focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        {pick(locale, "মূল অংশে যান", "Skip to content")}
      </a>
      <aside
        className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-background md:flex", collapsed ? "w-[64px]" : "w-[232px]")}
        data-testid="admin-sidebar"
      >
        <SidebarHead session={session} collapsed={collapsed} />
        <SideNav groups={groups} pathname={pathname} collapsed={collapsed} />
        <div className={cn("border-t border-border p-2", collapsed && "flex justify-center")}>
          <IconButton
            label={collapsed ? pick(locale, "সাইডবার বড় করুন", "Expand sidebar") : pick(locale, "সাইডবার ছোট করুন", "Collapse sidebar")}
            variant="ghost"
            size="sm"
            onClick={toggle}
            data-testid="admin-sidebar-toggle"
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </IconButton>
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" width="max-w-[280px]" aria-describedby={undefined}>
          <DialogTitle className="sr-only">{consoleTitleLocalized(session.role, locale)}</DialogTitle>
          <SidebarHead session={session} collapsed={false} />
          <SideNav groups={groups} pathname={pathname} collapsed={false} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar session={session} onMenu={() => setMobileOpen(true)} />
        <main id="admin-main" className="min-w-0 flex-1" tabIndex={-1}>
          {allowed ? children : <ForbiddenArea homeHref="/admin" homeLabel={pick(locale, "সারসংক্ষেপে ফিরে যান", "Back to the overview")} />}
        </main>
      </div>
    </div>
  );
}

function SidebarHead({ session, collapsed }: { session: AdminSession; collapsed: boolean }) {
  const { locale } = useLocale();
  const title = consoleTitleLocalized(session.role, locale);
  return (
    <div className={cn("flex h-header shrink-0 items-center gap-2.5 px-4", collapsed && "justify-center px-0")}>
      <Link href="/admin" className="flex items-center gap-2.5 rounded-md focus-visible:ring-2" aria-label={title}>
        <LogoMark />
        {collapsed ? null : (
          <div className="flex flex-col">
            <span className="font-display text-[15px] font-bold tracking-tight text-foreground leading-tight">CrackNCode</span>
            <span className="text-[11px] font-bold text-primary uppercase tracking-wider">{title}</span>
          </div>
        )}
      </Link>
    </div>
  );
}

function SideNav({ groups, pathname, collapsed }: { groups: AdminNavGroup[]; pathname: string; collapsed: boolean }) {
  const active = activeNavHref(pathname, groups);
  const { locale } = useLocale();
  return (
    <nav aria-label={pick(locale, "অ্যাডমিন নেভিগেশন", "Admin areas")} className="min-h-0 flex-1 overflow-y-auto px-2 pb-4" data-testid="admin-nav">
      {groups.map((g, gi) => {
        const groupLabel = g.label ? (locale === "bn" ? (GROUP_BN[g.label] ?? g.label) : g.label) : null;
        return (
        <div key={g.label ?? gi} className={cn(gi > 0 && "mt-5")}>
          {groupLabel ? (
            collapsed ? (
              <div className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden />
            ) : (
              <p className="mb-1.5 px-3 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-subtle-foreground">{groupLabel}</p>
            )
          ) : null}
          <ul className="space-y-0.5">
            {g.items.map((i) => {
              const current = active === i.href;
              const itemLabel = locale === "bn" ? (NAV_BN[i.label] ?? i.label) : i.label;
              const link = (
                <Link
                  href={i.href}
                  aria-current={current ? "page" : undefined}
                  aria-label={collapsed ? itemLabel : undefined}
                  data-testid={`admin-nav-${i.href.split("/")[2] ?? "overview"}`}
                  className={cn(
                    "flex h-9 items-center gap-2.5 rounded-[10px] text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    collapsed ? "justify-center" : "px-3",
                    current ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <i.icon className={cn("size-[18px] shrink-0", current ? "text-primary" : "text-subtle-foreground")} aria-hidden />
                  {collapsed ? null : <span className="truncate">{itemLabel}</span>}
                </Link>
              );
              return (
                <li key={i.href}>
                  {collapsed ? (
                    <Tooltip content={itemLabel} side="right">
                      {link}
                    </Tooltip>
                  ) : (
                    link
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        );
      })}
    </nav>
  );
}

function TopBar({ session, onMenu }: { session: AdminSession; onMenu: () => void }) {
  const name = useProductName();
  const { locale } = useLocale();
  return (
    <header className="sticky top-0 z-40 flex h-header shrink-0 items-center gap-2 border-b border-border/70 bg-background/85 px-3 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70 sm:gap-3 sm:px-6">
      <IconButton label={pick(locale, "মেনু খুলুন", "Open menu")} variant="ghost" size="md" className="shrink-0 md:hidden" onClick={onMenu} data-testid="admin-menu">
        <Menu />
      </IconButton>
      <div className="flex min-w-0 items-center gap-2" data-testid="admin-academy-name">
        <span className="truncate font-display text-[14.5px] font-bold text-foreground">{name}</span>
        <span className="hidden shrink-0 rounded-md border border-primary/20 bg-primary-soft px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary sm:inline-block">
          {consoleTitleLocalized(session.role, locale)}
        </span>
      </div>
      <div className="flex shrink-0 flex-1 items-center justify-end gap-2 sm:gap-3">
        <Link href="/" className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold text-muted-foreground transition-colors hover:text-primary sm:text-[13.5px]" data-testid="admin-view-site">
          <span className="hidden sm:inline">{pick(locale, "মূল সাইট দেখুন", "View public site")}</span>
          <span className="sm:hidden">{pick(locale, "সাইট", "Site")}</span>
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
        <LocaleToggle />
        <ThemeToggle testId="admin-theme" />
        <AvatarMenu />
      </div>
    </header>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh" aria-busy>
      <div className="hidden w-[232px] shrink-0 space-y-3 border-r border-border p-4 md:block">
        <Skeleton className="h-8 w-28" />
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-8" />
        ))}
      </div>
      <div className="flex-1 space-y-4 p-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}
