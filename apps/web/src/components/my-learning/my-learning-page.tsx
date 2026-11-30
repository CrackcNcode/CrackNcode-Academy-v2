"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Flame,
  GraduationCap,
  PlayCircle,
  Printer,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { isApiError } from "@open-lms/api-client";
import type { Certificate, CourseCard as CourseCardDto, LearningEntry, LearningSummary, Page as PageDto } from "@open-lms/types";
import { Button, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle, EmptyState, Skeleton, toast } from "@open-lms/ui";
import { CertificateCanvas, createPresetDesign } from "@/components/certificates/certificate-canvas";
import { learnHref } from "@/components/classroom/classroom-context";
import { ErrorState, LoadMore } from "@/components/common/states";
import { CourseCard, CourseCardSkeleton, CourseGrid, courseHref } from "@/components/course/course-card";
import { CourseCover } from "@/components/course/course-cover";
import { Page } from "@/components/shell/layouts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { saveBlob } from "@/lib/download";
import { errorMessage } from "@/lib/errors";
import { usePagedList } from "@/lib/hooks/queries";
import { formatDate, formatNumber, pick, useLocale, type Locale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";

type Tab = "in-progress" | "completed" | "saved" | "certificates";
const TABS: { value: Tab; labelEn: string; labelBn: string }[] = [
  { value: "in-progress", labelEn: "In Progress", labelBn: "চলমান" },
  { value: "completed", labelEn: "Completed", labelBn: "সম্পন্ন" },
  { value: "saved", labelEn: "Saved", labelBn: "সংরক্ষিত" },
  { value: "certificates", labelEn: "Certificates", labelBn: "সার্টিফিকেট" },
];

function formatMinutes(minutes: number, locale: Locale = "en"): string {
  if (minutes <= 0) return locale === "bn" ? "০ মিনিট" : "0 min";
  if (minutes < 60) {
    return locale === "bn" ? `${formatNumber(minutes, "bn")} মিনিট` : `${minutes} min`;
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (locale === "bn") {
    return m > 0
      ? `${formatNumber(h, "bn")} ঘণ্টা ${formatNumber(m, "bn")} মিনিট`
      : `${formatNumber(h, "bn")} ঘণ্টা`;
  }
  return m > 0 ? `${h} h ${m} min` : `${h} h`;
}

/** "3 in progress · 2 completed · 1 certificate · 45 min this week · 4 day streak", only the parts that are real. */
export function summaryLine(s: LearningSummary, locale: Locale = "en"): string {
  if (locale === "bn") {
    const parts = [
      `${formatNumber(s.inProgress, "bn")}টি চলমান`,
      `${formatNumber(s.completed, "bn")}টি সম্পন্ন`,
      `${formatNumber(s.certificates, "bn")}টি সার্টিফিকেট`,
      s.minutesThisWeek > 0 ? `এই সপ্তাহে ${formatMinutes(s.minutesThisWeek, "bn")}` : null,
      s.streakDays > 1 ? `${formatNumber(s.streakDays, "bn")} দিনের ধারাবাহিকতা` : null,
    ];
    return parts.filter(Boolean).join(" · ");
  }
  const parts = [
    `${s.inProgress} in progress`,
    `${s.completed} completed`,
    `${s.certificates} ${s.certificates === 1 ? "certificate" : "certificates"}`,
    s.minutesThisWeek > 0 ? `${formatMinutes(s.minutesThisWeek)} this week` : null,
    s.streakDays > 1 ? `${s.streakDays} day streak` : null,
  ];
  return parts.filter(Boolean).join(" · ");
}

function getGreeting(locale: Locale): string {
  const hour = new Date().getHours();
  if (hour < 12) return pick(locale, "সুপ্রভাত", "Good morning");
  if (hour < 18) return pick(locale, "শুভ অপরাহ্ণ", "Good afternoon");
  return pick(locale, "শুভ সন্ধ্যা", "Good evening");
}

export function MyLearningPage() {
  return (
    <Suspense fallback={null}>
      <MyLearning />
    </Suspense>
  );
}

function MyLearning() {
  const router = useRouter();
  const params = useSearchParams();
  const { locale } = useLocale();
  const raw = params?.get("tab") as Tab | null;
  const tab: Tab = raw && TABS.some((t) => t.value === raw) ? raw : "in-progress";

  const { user } = useAuth();
  const summaryQuery = useQuery({ queryKey: qk.mySummary, queryFn: () => api().my.summary(), meta: { silent: true } });
  const inProgressList = usePagedList<LearningEntry>({
    queryKey: qk.myLearning("in_progress"),
    fetchPage: (cursor) => api().my.learning({ status: "in_progress", cursor, limit: 20 }),
  });

  const summary = summaryQuery.data;
  const firstActiveCourse = useMemo(() => inProgressList.items.find((e) => e.active) ?? inProgressList.items[0] ?? null, [inProgressList.items]);

  const totalEnrolled = summary ? summary.inProgress + summary.completed : 0;
  const masteryPercent = useMemo(() => {
    if (!summary || totalEnrolled === 0) return 0;
    const completedWeight = summary.completed * 100;
    const inProgressAvg =
      inProgressList.items.length > 0
        ? inProgressList.items.reduce((acc, item) => acc + item.progressPercent, 0) / inProgressList.items.length
        : 0;
    const weighted = (completedWeight + summary.inProgress * inProgressAvg) / totalEnrolled;
    return Math.round(weighted);
  }, [summary, totalEnrolled, inProgressList.items]);

  const switchTab = (next: Tab) => {
    router.push(next === "in-progress" ? "/my-learning" : `/my-learning?tab=${next}`, { scroll: false });
  };

  const firstName = user?.displayName?.trim() || pick(locale, "শিক্ষার্থী", "Learner");

  return (
    <Page width="wide" className="space-y-8">
      {/* 1. Header & Welcome Area */}
      <section className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[28px] font-bold tracking-[-0.02em] text-foreground sm:text-[34px]">
            {getGreeting(locale)}, {firstName}!
          </h1>
          <div className="mt-1.5 text-[14.5px] text-muted-foreground">
            {summary ? (
              <span data-testid="my-learning-summary">{summaryLine(summary, locale)}</span>
            ) : (
              <Skeleton className="h-4 w-72" />
            )}
          </div>
        </div>

        {/* Quick Status Pill Badges */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2 shadow-sm">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
            </span>
            <div className="flex flex-col">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {pick(locale, "সক্রিয় ধারা", "Active Streak")}
              </span>
              <span className="font-display text-[15px] font-bold leading-tight text-foreground">
                {summary
                  ? pick(locale, `${formatNumber(summary.streakDays, "bn")} দিন`, `${summary.streakDays} ${summary.streakDays === 1 ? "Day" : "Days"}`)
                  : "—"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-2 shadow-sm">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Clock className="size-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {pick(locale, "এই সপ্তাহে", "This Week")}
              </span>
              <span className="font-display text-[15px] font-bold leading-tight text-foreground">
                {summary ? formatMinutes(summary.minutesThisWeek, locale) : "—"}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Top 3 Metric Cards */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {/* Card 1: Streak */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {pick(locale, "শেখার ধারাবাহিকতা", "Learning Streak")}
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-[36px] font-bold leading-none tracking-tight text-foreground">
                  {summary ? formatNumber(summary.streakDays, locale) : "—"}
                </span>
                <span className="font-display text-[16px] font-semibold text-muted-foreground">
                  {pick(locale, "দিন", summary?.streakDays === 1 ? "Day" : "Days")}
                </span>
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Flame className="size-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-primary">
              <TrendingUp className="size-4" />
              <span>
                {summary && summary.minutesThisWeek > 0
                  ? pick(locale, `এই সপ্তাহে ${formatMinutes(summary.minutesThisWeek, "bn")}`, `${formatMinutes(summary.minutesThisWeek)} this week`)
                  : pick(locale, "আপনার ধারাবাহিকতা বজায় রাখুন", "Keep your streak going")}
              </span>
            </div>
            <svg className="h-5 w-16 text-primary" fill="none" viewBox="0 0 80 24" aria-hidden>
              <path d="M0 20 L15 17 L30 19 L45 10 L60 12 L78 2" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
            </svg>
          </div>
        </div>

        {/* Card 2: Courses Completed */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {pick(locale, "সম্পন্ন কোর্স", "Courses Completed")}
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-[36px] font-bold leading-none tracking-tight text-foreground">
                  {summary ? formatNumber(summary.completed, locale) : "—"}
                </span>
                <span className="font-display text-[16px] font-semibold text-muted-foreground">
                  / {summary ? formatNumber(totalEnrolled, locale) : "—"}
                </span>
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-5" />
            </div>
          </div>
          <div className="mt-4 border-t border-border/60 pt-3">
            <div className="mb-1.5 flex items-center justify-between text-[12px]">
              <span className="text-muted-foreground">{pick(locale, "সম্পন্নতার হার", "Completion Rate")}</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {totalEnrolled > 0 && summary
                  ? `${formatNumber(Math.round((summary.completed / totalEnrolled) * 100), locale)}%`
                  : `${formatNumber(0, locale)}%`}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-700"
                style={{ width: `${totalEnrolled > 0 && summary ? Math.round((summary.completed / totalEnrolled) * 100) : 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 3: Certificates Earned */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {pick(locale, "অর্জিত সার্টিফিকেট", "Certificates Earned")}
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-[36px] font-bold leading-none tracking-tight text-foreground">
                  {summary ? formatNumber(summary.certificates, locale) : "—"}
                </span>
                <span className="font-display text-[16px] font-semibold text-muted-foreground">
                  {pick(locale, "যাচাইকৃত", "Verified")}
                </span>
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Award className="size-5" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
            <span className="inline-flex items-center gap-1.5 rounded bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-primary" />
              {summary?.inProgress
                ? pick(locale, `${formatNumber(summary.inProgress, "bn")}টি চলমান`, `${summary.inProgress} in progress`)
                : pick(locale, "শেয়ারযোগ্য সনদ", "Shareable credentials")}
            </span>
            <button
              type="button"
              onClick={() => switchTab("certificates")}
              className="flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline"
            >
              {pick(locale, "সব দেখুন", "View all")} <ArrowRight className="size-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* 3. Main Hero Row (Continue Learning Banner + Learning Progress Ring) */}
      <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Continue Learning Banner */}
        <div className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 p-6 text-zinc-50 shadow-md sm:p-8 lg:col-span-8 dark:bg-zinc-950">
          <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-primary/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 right-1/3 h-64 w-64 rounded-full bg-blue-500/15 blur-2xl" />

          {inProgressList.isPending ? (
            <div className="relative z-10 space-y-4">
              <Skeleton className="h-6 w-36 bg-zinc-800" />
              <Skeleton className="h-9 w-3/4 bg-zinc-800" />
              <Skeleton className="h-4 w-1/2 bg-zinc-800" />
              <Skeleton className="mt-4 h-3 w-full bg-zinc-800" />
            </div>
          ) : firstActiveCourse ? (
            <div className="relative z-10 flex h-full flex-col justify-between gap-6">
              <div>
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-primary-foreground">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-primary-foreground" />
                    {pick(locale, "শেখা চালিয়ে যান", "Continue Learning")}
                  </span>
                  <span className="text-[12.5px] text-zinc-300">
                    {pick(
                      locale,
                      `${formatNumber(firstActiveCourse.totalItems, "bn")}টি লেসনের মধ্যে ${formatNumber(firstActiveCourse.completedItems, "bn")}টি সম্পন্ন`,
                      `${firstActiveCourse.completedItems} of ${firstActiveCourse.totalItems} lessons completed`,
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
                  <div className="md:col-span-8">
                    <h2 className="font-display text-[24px] font-bold leading-snug tracking-tight text-white sm:text-[28px]">
                      {firstActiveCourse.course.title}
                    </h2>
                    <p className="mt-2 text-[14px] text-zinc-300">
                      <span className="font-semibold text-rose-300">{pick(locale, "পরবর্তী: ", "Next: ")}</span>
                      {firstActiveCourse.resumeItem
                        ? firstActiveCourse.resumeItem.title
                        : pick(locale, "প্রথম লেসন শুরু করুন", "Start the first lesson")}
                    </p>

                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between text-[12.5px]">
                        <span className="text-zinc-300">{pick(locale, "কোর্স সম্পন্নতা", "Course Completion")}</span>
                        <span className="font-bold text-white">{formatNumber(firstActiveCourse.progressPercent, locale)}%</span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-primary to-rose-400 transition-all duration-700"
                          style={{ width: `${firstActiveCourse.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <Button asChild size="md" className="gap-2">
                        <Link
                          href={
                            firstActiveCourse.active
                              ? learnHref(firstActiveCourse.course.slug, firstActiveCourse.resumeItem?.id)
                              : courseHref(firstActiveCourse.course.slug)
                          }
                        >
                          <span>
                            {firstActiveCourse.resumeItem
                              ? pick(locale, "লেসন চালিয়ে যান", "Resume Lesson")
                              : pick(locale, "কোর্স শুরু করুন", "Start Course")}
                          </span>
                          <PlayCircle className="size-4" />
                        </Link>
                      </Button>
                      <Button asChild variant="ghost" size="md" className="text-zinc-200 hover:bg-zinc-800 hover:text-white">
                        <Link href={courseHref(firstActiveCourse.course.slug)}>
                          <BookOpen className="mr-1.5 size-4" />
                          {pick(locale, "সিলেবাস দেখুন", "View Syllabus")}
                        </Link>
                      </Button>
                    </div>
                  </div>

                  {/* Mini Progress Snapshot Card (Desktop) */}
                  <div className="hidden md:col-span-4 md:block">
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950/80 p-3.5 font-mono text-[11px] leading-relaxed text-zinc-300 shadow-inner">
                      <div className="mb-2 flex items-center justify-between border-b border-zinc-800 pb-2 text-zinc-400">
                        <span className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full bg-primary" />
                          session.status
                        </span>
                        <span className="text-[10px] font-semibold text-emerald-400">ACTIVE</span>
                      </div>
                      <p className="text-zinc-400">
                        course: <span className="text-zinc-100">{firstActiveCourse.course.slug}</span>
                      </p>
                      <p className="text-zinc-400">
                        lessons:{" "}
                        <span className="text-rose-300">
                          {firstActiveCourse.completedItems}/{firstActiveCourse.totalItems}
                        </span>
                      </p>
                      <p className="text-zinc-400">
                        progress: <span className="text-emerald-400">{firstActiveCourse.progressPercent}%</span>
                      </p>
                      <div className="mt-3 flex items-center justify-between border-t border-zinc-800 pt-2 text-[10px] text-zinc-400">
                        <span>{firstActiveCourse.course.categories[0]?.name ?? "Academy"}</span>
                        <span className="font-semibold text-emerald-400">Ready</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex flex-col items-start justify-center gap-4 py-4">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-primary-foreground">
                <Sparkles className="size-3.5" />
                {pick(locale, "শুরু করুন", "Get Started")}
              </span>
              <h2 className="font-display text-[24px] font-bold text-white sm:text-[28px]">
                {pick(locale, "আপনার পরবর্তী কোর্স শুরু করতে প্রস্তুত?", "Ready to start your next course?")}
              </h2>
              <p className="max-w-lg text-[14px] text-zinc-300">
                {pick(
                  locale,
                  "আপনার অগ্রগতি ট্র্যাক করতে, যাচাইকৃত সার্টিফিকেট অর্জন করতে এবং শেখার ধারাবাহিকতা গড়তে ক্যাটালগ দেখুন এবং একটি কোর্সে এনরোল করুন।",
                  "Explore the catalog and enroll in a course to track your progress, earn verified certificates, and build your learning streak.",
                )}
              </p>
              <Button asChild className="mt-1">
                <Link href="/courses">
                  {pick(locale, "কোর্স দেখুন", "Browse Courses")} <ArrowRight className="ml-1.5 size-4" />
                </Link>
              </Button>
            </div>
          )}
        </div>

        {/* Learning Progress Ring Card */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-6 shadow-sm lg:col-span-4">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-display text-[17px] font-semibold text-foreground">
              {pick(locale, "শেখার অগ্রগতি", "Learning Progress")}
            </h3>
            <span className="rounded-md bg-muted px-2.5 py-1 text-[11.5px] font-medium text-muted-foreground">
              {pick(locale, "সামগ্রিক", "Overall")}
            </span>
          </div>

          <div className="my-3 flex flex-col items-center justify-center">
            <div className="relative flex h-36 w-36 items-center justify-center">
              <svg className="h-full w-full -rotate-90 transform" viewBox="0 0 120 120" aria-hidden>
                <circle className="text-muted" cx="60" cy="60" fill="none" r="50" stroke="currentColor" strokeWidth="10" />
                <circle
                  className="text-primary transition-all duration-700"
                  cx="60"
                  cy="60"
                  fill="none"
                  r="50"
                  stroke="currentColor"
                  strokeDasharray="314.15"
                  strokeDashoffset={314.15 * (1 - masteryPercent / 100)}
                  strokeLinecap="round"
                  strokeWidth="10"
                />
              </svg>
              <div className="absolute flex flex-col items-center justify-center">
                <span className="font-display text-[30px] font-bold tracking-tight text-foreground">
                  {formatNumber(masteryPercent, locale)}%
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {pick(locale, "দক্ষতা", "Mastery")}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-border pt-3 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                {pick(locale, "চলমান কোর্স", "Courses in Progress")}
              </span>
              <span className="font-semibold text-foreground">
                {summary ? pick(locale, `${formatNumber(summary.inProgress, "bn")}টি সক্রিয়`, `${summary.inProgress} Active`) : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                {pick(locale, "সম্পন্ন কোর্স", "Courses Completed")}
              </span>
              <span className="font-semibold text-foreground">
                {summary ? pick(locale, `${formatNumber(summary.completed, "bn")}টি সম্পন্ন`, `${summary.completed} Finished`) : "—"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-muted-foreground">
                <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
                {pick(locale, "এই সপ্তাহের সময়", "Time This Week")}
              </span>
              <span className="font-semibold text-foreground">{summary ? formatMinutes(summary.minutesThisWeek, locale) : "—"}</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. My Courses / Tabs Section */}
      <section className="space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div role="tablist" aria-label={pick(locale, "আমার শেখা", "My learning")} className="flex flex-wrap items-center gap-1.5 rounded-xl bg-muted p-1">
            {TABS.map((t) => {
              const active = tab === t.value;
              const count =
                t.value === "in-progress"
                  ? summary?.inProgress
                  : t.value === "completed"
                    ? summary?.completed
                    : t.value === "certificates"
                      ? summary?.certificates
                      : undefined;
              return (
                <button
                  key={t.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchTab(t.value)}
                  className={
                    active
                      ? "rounded-lg bg-card px-4 py-1.5 text-[13px] font-semibold text-primary shadow-sm transition-colors"
                      : "rounded-lg px-4 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                  }
                >
                  {pick(locale, t.labelBn, t.labelEn)}
                  {typeof count === "number" ? ` (${formatNumber(count, locale)})` : ""}
                </button>
              );
            })}
          </div>

          <Link href="/courses" className="flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
            <span>{pick(locale, "সব কোর্স দেখুন", "Browse All Courses")}</span>
            <ArrowRight className="size-4" />
          </Link>
        </div>

        <div>
          {tab === "in-progress" ? <EntryList status="in_progress" /> : null}
          {tab === "completed" ? <EntryList status="completed" /> : null}
          {tab === "saved" ? <SavedTab /> : null}
          {tab === "certificates" ? <CertificatesTab /> : null}
        </div>
      </section>

      {/* 5. Bottom Summary Grid: Recent Certificates & Bookmarked Lessons */}
      {tab !== "certificates" && tab !== "saved" ? (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <RecentCertificatesWidget onViewAll={() => switchTab("certificates")} />
          <RecentBookmarksWidget onViewAll={() => switchTab("saved")} />
        </section>
      ) : null}
    </Page>
  );
}

function EntryList({ status }: { status: "in_progress" | "completed" }) {
  const { locale } = useLocale();
  const list = usePagedList<LearningEntry>({
    queryKey: qk.myLearning(status),
    fetchPage: (cursor) => api().my.learning({ status, cursor, limit: 20 }),
  });

  if (list.isPending) {
    return (
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            <Skeleton className="aspect-video w-full" />
            <div className="space-y-3 p-4">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="mt-4 h-2 w-full" />
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (list.isError) return <ErrorState error={list.error} onRetry={() => void list.refetch()} />;

  if (!list.items.length) {
    return status === "in_progress" ? (
      <EmptyState
        icon={<GraduationCap />}
        title={pick(locale, "চলমান কোনো কোর্স নেই", "Nothing in progress")}
        description={pick(locale, "আপনি যে কোর্সগুলো শুরু করবেন সেগুলো আপনার অগ্রগতিসহ এখানে দেখাবে।", "Courses you start show up here with your progress.")}
        action={
          <Button asChild>
            <Link href="/courses">{pick(locale, "কোর্স দেখুন", "Browse courses")}</Link>
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={<Award />}
        title={pick(locale, "এখনও কোনো কোর্স সম্পন্ন হয়নি", "No completed courses yet")}
        description={pick(locale, "একটি কোর্সের প্রতিটি লেসন শেষ করলে সেটি এখানে চলে আসবে।", "Finish every lesson in a course and it moves here.")}
      />
    );
  }

  return (
    <>
      <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3" data-testid="my-learning-list">
        {list.items.map((e) => (
          <EntryCard key={e.enrollmentId} entry={e} />
        ))}
      </ul>
      <LoadMore sentinelRef={list.sentinelRef} loading={list.isFetchingNextPage} hasMore={!!list.hasNextPage} />
    </>
  );
}

function EntryCard({ entry: e }: { entry: LearningEntry }) {
  const { locale } = useLocale();
  const c = e.course;
  const href = e.active ? learnHref(c.slug, e.resumeItem?.id) : courseHref(c.slug);
  const categoryName = c.categories[0]?.name;

  return (
    <li
      className="group flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all duration-300 hover:shadow-md"
      data-testid="learning-entry"
    >
      <div>
        <Link href={href} className="relative block overflow-hidden" tabIndex={-1} aria-hidden>
          <CourseCover src={c.coverUrl} title={c.title} seed={c.categories[0]?.slug ?? c.slug} size="sm" rounded="none" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
          <div className="absolute left-3 top-3 flex items-center gap-2">
            {categoryName ? (
              <span className="rounded bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                {categoryName}
              </span>
            ) : null}
          </div>
          <span className="absolute right-3 top-3 rounded bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
            {formatNumber(e.progressPercent, locale)}%
          </span>
        </Link>

        <div className="p-4">
          <Link href={href} className="line-clamp-2 font-display text-[17px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
            {c.title}
          </Link>
          <p className="mt-1 truncate text-[12.5px] text-muted-foreground">{c.instructors.map((i) => i.displayName).join(", ")}</p>

          {e.active ? (
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                <span className="text-muted-foreground">
                  {pick(
                    locale,
                    `${formatNumber(e.totalItems, "bn")}টি লেসনের মধ্যে ${formatNumber(e.completedItems, "bn")}টি`,
                    `${e.completedItems} of ${e.totalItems} lessons`,
                  )}
                </span>
                <span className="font-bold text-primary">{formatNumber(e.progressPercent, locale)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${e.progressPercent}%` }} />
              </div>
            </div>
          ) : (
            <p className="mt-3 text-[13px]" data-testid="learning-lapsed">
              <span className="font-semibold text-foreground">{pick(locale, "অ্যাক্সেস শেষ হয়েছে।", "Access ended.")}</span>{" "}
              <span className="text-muted-foreground">
                {pick(
                  locale,
                  `আপনার অগ্রগতি (${formatNumber(e.progressPercent, "bn")}%) সংরক্ষিত আছে।`,
                  `Your progress (${e.progressPercent}%) is kept.`,
                )}
              </span>
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 px-4 pb-4 pt-1">
        {e.active ? (
          <>
            {e.completedAt ? (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] text-muted-foreground">
                  {pick(locale, `সম্পন্ন: ${formatDate(e.completedAt, locale, { dateStyle: "medium" })}`, `Completed ${formatDate(e.completedAt, locale, { dateStyle: "medium" })}`)}
                </span>
                {e.certificate ? (
                  <Link href={`/verify/${encodeURIComponent(e.certificate.serial)}`} className="text-[12.5px] font-semibold text-link hover:underline">
                    {pick(locale, "সার্টিফিকেট দেখুন", "View certificate")}
                  </Link>
                ) : null}
              </div>
            ) : (
              <Button asChild size="sm" className="w-full" data-testid="learning-resume">
                <Link href={learnHref(c.slug, e.resumeItem?.id)}>
                  {e.resumeItem
                    ? pick(locale, `চালিয়ে যান: ${e.resumeItem.title}`, `Resume: ${e.resumeItem.title}`)
                    : pick(locale, "কোর্স শুরু করুন", "Start the course")}
                </Link>
              </Button>
            )}
            {e.validUntil && !e.completedAt ? (
              <span className="text-center text-[11.5px] text-muted-foreground">
                {pick(locale, `অ্যাক্সেস ${formatDate(e.validUntil, locale, { dateStyle: "medium" })} পর্যন্ত`, `Access until ${formatDate(e.validUntil, locale, { dateStyle: "medium" })}`)}
              </span>
            ) : null}
          </>
        ) : (
          <Button asChild variant="outline" size="sm" className="w-full">
            <Link href={courseHref(c.slug)}>{pick(locale, "চালিয়ে যাওয়ার উপায় দেখুন", "See ways to continue")}</Link>
          </Button>
        )}
      </div>
    </li>
  );
}

function RecentCertificatesWidget({ onViewAll }: { onViewAll: () => void }) {
  const { locale } = useLocale();
  const q = useQuery({ queryKey: qk.myCertificates, queryFn: () => api().my.certificates(), meta: { silent: true } });

  return (
    <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-[17px] font-semibold text-foreground">
            {pick(locale, "সাম্প্রতিক সার্টিফিকেট", "Recent Certificates")}
          </h3>
          <button type="button" onClick={onViewAll} className="text-[12px] font-semibold text-primary hover:underline">
            {pick(locale, "সব দেখুন", "View All")}
          </button>
        </div>
        {q.isPending ? (
          <Skeleton className="h-28 w-full" />
        ) : !q.data?.length ? (
          <p className="py-6 text-center text-[13px] text-muted-foreground">
            {pick(locale, "সার্টিফিকেটযুক্ত একটি কোর্স সম্পন্ন করলে সেটি এখানে দেখা যাবে।", "Complete a course that offers a certificate and it will appear here.")}
          </p>
        ) : (
          <div className="space-y-3">
            {q.data.slice(0, 3).map((c) => (
              <div key={c.serial} className="flex items-start gap-3 rounded-lg bg-muted/50 p-3 transition-colors hover:bg-muted">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Award className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/verify/${encodeURIComponent(c.serial)}`} className="block truncate text-[13.5px] font-semibold text-foreground hover:text-primary">
                    {c.courseTitle}
                  </Link>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {pick(locale, `ইস্যু: ${formatDate(c.issuedAt, locale, { dateStyle: "medium" })}`, `Issued ${formatDate(c.issuedAt, locale, { dateStyle: "medium" })}`)}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="font-mono text-[11px] text-link">ID: {c.serial}</span>
                    <Link href={`/verify/${encodeURIComponent(c.serial)}`} className="text-[11.5px] font-semibold text-primary hover:underline">
                      {pick(locale, "যাচাই করুন", "Verify")}
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function RecentBookmarksWidget({ onViewAll }: { onViewAll: () => void }) {
  const { locale } = useLocale();
  const list = usePagedList<{ item: { id: string; title: string; kind: string }; course: { slug: string; title: string }; createdAt: string; id?: string }>({
    queryKey: qk.myBookmarks,
    fetchPage: async (cursor) => {
      const page = await api().my.bookmarks({ cursor, limit: 10 });
      return { ...page, items: page.items.map((b) => ({ ...b, id: b.item.id })) };
    },
  });

  return (
    <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-[17px] font-semibold text-foreground">
            {pick(locale, "বুকমার্ক করা লেসন", "Bookmarked Lessons")}
          </h3>
          <button type="button" onClick={onViewAll} className="text-[12px] font-semibold text-primary hover:underline">
            {pick(locale, "সব দেখুন", "View All")}
          </button>
        </div>
        {list.isPending ? (
          <Skeleton className="h-28 w-full" />
        ) : !list.items.length ? (
          <p className="py-6 text-center text-[13px] text-muted-foreground">
            {pick(locale, "ক্লাসরুমের ভেতর থেকে লেসন বুকমার্ক করলে দ্রুত ফিরে আসার জন্য সেগুলো এখানে দেখাবে।", "Bookmark lessons inside the classroom to jump back to them here.")}
          </p>
        ) : (
          <div className="space-y-2.5">
            {list.items.slice(0, 4).map((b) => (
              <Link
                key={b.item.id}
                href={learnHref(b.course.slug, b.item.id)}
                className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 p-3 transition-colors hover:bg-muted"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Bookmark className="size-4 shrink-0 text-primary" />
                  <span className="truncate text-[13.5px] font-medium text-foreground">{b.item.title}</span>
                </div>
                <span className="shrink-0 truncate text-[12px] text-muted-foreground">{b.course.title}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SavedTab() {
  const qc = useQueryClient();
  const { locale } = useLocale();
  const saved = usePagedList<CourseCardDto>({ queryKey: qk.mySaved, fetchPage: (cursor) => api().my.saved({ cursor, limit: 24 }) });
  const unsave = useMutation({
    mutationFn: (c: CourseCardDto) => api().catalog.unsave(c.slug),
    onMutate: async (c) => {
      await qc.cancelQueries({ queryKey: qk.mySaved });
      const prev = qc.getQueryData<InfiniteData<PageDto<CourseCardDto>>>(qk.mySaved);
      qc.setQueryData<InfiniteData<PageDto<CourseCardDto>>>(qk.mySaved, (d) =>
        d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.filter((x) => x.id !== c.id) })) } : d
      );
      return { prev };
    },
    onError: (_e, _c, ctx) => ctx?.prev && qc.setQueryData(qk.mySaved, ctx.prev),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.catalogAll });
      void qc.invalidateQueries({ queryKey: qk.courseAll });
    },
  });
  return (
    <div className="space-y-12">
      <section aria-labelledby="saved-courses">
        <h2 id="saved-courses" className="mb-4 font-display text-[20px] font-semibold tracking-[-0.01em]">
          {pick(locale, "সংরক্ষিত কোর্সসমূহ", "Saved courses")}
        </h2>
        {saved.isPending ? (
          <CourseGrid>
            {Array.from({ length: 4 }, (_, i) => (
              <CourseCardSkeleton key={i} />
            ))}
          </CourseGrid>
        ) : !saved.items.length ? (
          <EmptyState
            compact
            icon={<Bookmark />}
            title={pick(locale, "কোনো সংরক্ষিত কোর্স নেই", "No saved courses")}
            description={pick(locale, "পরে সহজে খুঁজে পেতে যেকোনো কোর্স কার্ড থেকে সংরক্ষণ করুন।", "Save a course from its card to find it here later.")}
          />
        ) : (
          <>
            <CourseGrid>
              {saved.items.map((c) => (
                <CourseCard key={c.id} course={c} onToggleSave={(x) => unsave.mutate(x)} />
              ))}
            </CourseGrid>
            <LoadMore sentinelRef={saved.sentinelRef} loading={saved.isFetchingNextPage} hasMore={!!saved.hasNextPage} />
          </>
        )}
      </section>
      <Bookmarks />
    </div>
  );
}

function Bookmarks() {
  const { locale } = useLocale();
  const list = usePagedList<{ item: { id: string; title: string; kind: string }; course: { slug: string; title: string }; createdAt: string; id?: string }>({
    queryKey: qk.myBookmarks,
    fetchPage: async (cursor) => {
      const page = await api().my.bookmarks({ cursor, limit: 30 });
      return { ...page, items: page.items.map((b) => ({ ...b, id: b.item.id })) };
    },
  });
  return (
    <section aria-labelledby="bookmarks">
      <h2 id="bookmarks" className="mb-2 font-display text-[20px] font-semibold tracking-[-0.01em]">
        {pick(locale, "বুকমার্ক করা লেসনসমূহ", "Bookmarked lessons")}
      </h2>
      {list.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : !list.items.length ? (
        <p className="text-[14px] text-muted-foreground">
          {pick(locale, "ক্লাসরুমের কোর্স কন্টেন্ট তালিকা থেকে লেসন বুকমার্ক করলে পরে সেগুলো এখানে পাবেন।", "Bookmark lessons from the course content list in the classroom to come back to them.")}
        </p>
      ) : (
        <>
          <ul className="divide-y divide-border border-y border-border" data-testid="my-bookmarks">
            {list.items.map((b) => (
              <li key={b.item.id}>
                <Link href={learnHref(b.course.slug, b.item.id)} className="flex flex-col py-3 hover:bg-muted/50 sm:flex-row sm:items-center sm:gap-4">
                  <span className="min-w-0 flex-1 truncate font-medium">{b.item.title}</span>
                  <span className="truncate text-[13px] text-muted-foreground">{b.course.title}</span>
                </Link>
              </li>
            ))}
          </ul>
          <LoadMore sentinelRef={list.sentinelRef} loading={list.isFetchingNextPage} hasMore={!!list.hasNextPage} />
        </>
      )}
    </section>
  );
}

function CertificatesTab() {
  const { locale } = useLocale();
  const q = useQuery({ queryKey: qk.myCertificates, queryFn: () => api().my.certificates() });
  if (q.isPending) return <Skeleton className="h-32 w-full" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data.length)
    return (
      <EmptyState
        icon={<Award />}
        title={pick(locale, "এখনও কোনো সার্টিফিকেট নেই", "No certificates yet")}
        description={pick(locale, "সার্টিফিকেটযুক্ত একটি কোর্স সম্পন্ন করলে তা শেয়ার করার জন্য প্রস্তুত হয়ে এখানে দেখাবে।", "Complete a course that offers a certificate and it appears here, ready to share.")}
      />
    );
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card px-4" data-testid="my-certificates">
      {q.data.map((c) => (
        <CertificateRow key={c.serial} cert={c} />
      ))}
    </ul>
  );
}

function CertificateRow({ cert: c }: { cert: Certificate }) {
  const { locale } = useLocale();
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const blob = await api().certificates.downloadPdf(c.serial);
      saveBlob(blob, `certificate-${c.serial}.pdf`);
    } catch (e) {
      if (isApiError(e) && e.code === "CERTIFICATE_RENDERING")
        toast.info({
          title: pick(locale, "আপনার সার্টিফিকেট তৈরি হচ্ছে", "Your certificate is being prepared"),
          description: pick(locale, "সাধারণত এক মিনিটের মধ্যে প্রস্তুত হয়ে যায়। কিছুক্ষণ পর আবার চেষ্টা করুন।", "It is usually ready within a minute. Try again shortly."),
        });
      else if (isApiError(e) && e.code === "NETWORK_ERROR" && c.pdfUrl) window.open(c.pdfUrl, "_blank", "noopener");
      else toast.error({ title: errorMessage(e, locale) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center" data-testid="certificate-row">
      <div className="min-w-0 flex-1">
        <Link href={`/verify/${encodeURIComponent(c.serial)}`} className="font-display text-[17px] font-semibold hover:text-primary">
          {c.courseTitle}
        </Link>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          {pick(locale, "ইস্যু:", "Issued")} {formatDate(c.issuedAt, locale, { dateStyle: "medium" })} · {pick(locale, "নং", "No.")} {c.serial}
          {c.revoked ? pick(locale, " · বাতিলকৃত", " · Revoked") : ""}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" size="sm" onClick={() => setPreviewOpen(true)}>
          <Eye className="mr-1 size-3.5" /> {pick(locale, "প্রিভিউ", "Preview")}
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href={`/verify/${encodeURIComponent(c.serial)}`}>{pick(locale, "যাচাই", "Verify")}</Link>
        </Button>
        {!c.revoked ? (
          <Button variant="outline" size="sm" onClick={() => void download()} loading={busy} data-testid="certificate-download">
            <Download /> PDF
          </Button>
        ) : null}
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              {c.courseTitle} · {c.serial}
            </DialogTitle>
          </DialogHeader>
          <DialogBody className="flex justify-center overflow-auto bg-muted/30 p-4">
            <CertificateCanvas
              design={c.templateSnapshot ?? createPresetDesign("MODERN")}
              widthPt={c.widthPt ?? 842}
              heightPt={c.heightPt ?? 595}
              scale={0.72}
              data={{
                studentName: c.learnerName,
                courseName: c.courseTitle,
                issueDate: formatDate(c.issuedAt, locale, { dateStyle: "medium" }),
                certificateId: c.serial,
                instructorName: c.instructorNames.join(", ") || c.academyName,
                academyName: c.academyName,
                verifyUrl: c.verifyUrl,
              }}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="mr-1.5 size-4" /> {pick(locale, "প্রিন্ট", "Print")}
            </Button>
            {!c.revoked ? (
              <Button onClick={() => void download()} loading={busy}>
                <Download className="mr-1.5 size-4" /> {pick(locale, "PDF ডাউনলোড করুন", "Download PDF")}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}
