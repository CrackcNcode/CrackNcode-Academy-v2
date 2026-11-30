"use client";

import { useEffect, useState } from "react";
import { BookOpen, Eye, Home, MessageSquare, Star, Users } from "lucide-react";
import type { CourseDetail, CurriculumItemPublic } from "@open-lms/types";
import { Skeleton, SkeletonText, cn } from "@open-lms/ui";
import { ErrorState, NotFoundState } from "@/components/common/states";
import { FullWidth } from "@/components/shell/layouts";
import { isApiError } from "@open-lms/api-client";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useDisplayCurrency } from "@/lib/currency";
import { useSaveCourse } from "@/lib/hooks/use-save-course";
import { pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import { useQuery } from "@tanstack/react-query";
import { CourseHero } from "./course-hero";
import { CourseInstructors } from "./course-instructors";
import { CourseOverview, RelatedCourses } from "./course-overview";
import { CourseQa } from "./course-qa";
import { CourseReviews } from "./course-reviews";
import { Curriculum } from "./curriculum";
import { PreviewDialog } from "./preview-dialog";
import { PurchaseBar, PurchaseCard } from "./purchase-card";

const SECTION_IDS = ["overview", "curriculum", "instructors", "reviews", "qa"] as const;
type SectionId = (typeof SECTION_IDS)[number];

/** Highlights the section nearest the top of the viewport (below the sticky strip). */
function useScrollSpy(ids: readonly string[], enabled: boolean): [string, (id: string) => void] {
  const [active, setActive] = useState(ids[0] ?? "");
  useEffect(() => {
    if (!enabled || typeof IntersectionObserver === "undefined") return;
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const visible = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set(e.target.id, e.isIntersecting);
        const first = ids.find((id) => visible.get(id));
        if (first) setActive(first);
      },
      { rootMargin: "-140px 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [ids, enabled]);

  const go = (id: string) => {
    setActive(id);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${id}`);
    }
    document.getElementById(id)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
  };
  return [active, go];
}

export function CoursePage({ slug }: { slug: string }) {
  const { status } = useAuth();
  const { locale } = useLocale();
  const { currency, ready } = useDisplayCurrency();
  const q = useQuery({
    queryKey: qk.course(slug, currency),
    queryFn: () => api().catalog.course(slug, currency),
    enabled: ready && status !== "loading",
  });
  const [preview, setPreview] = useState<CurriculumItemPublic | null>(null);
  const { toggle } = useSaveCourse();
  const [active, go] = useScrollSpy(SECTION_IDS, !!q.data);

  if (q.isError) {
    return (
      <main id="main" className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
        {isApiError(q.error) && q.error.status === 404 ? (
          <NotFoundState
            title={pick(locale, "এই কোর্সটি পাওয়া যায়নি", "This course is not available")}
            description={pick(locale, "এটি অপ্রকাশিত হতে পারে অথবা লিঙ্কটি ভুল হতে পারে।", "It may have been unpublished, or the link may be wrong.")}
          />
        ) : (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        )}
      </main>
    );
  }
  if (!q.data) return <CoursePageSkeleton />;
  const c = q.data;
  const onSave = c.viewer ? () => toggle(c) : undefined;
  const firstPreview = c.sections.flatMap((s) => s.items).find((i) => i.isPreview) ?? null;

  const tabs: { value: SectionId; label: string; icon: typeof Home; count?: number }[] = [
    { value: "overview", label: pick(locale, "সারসংক্ষেপ", "Overview"), icon: Home },
    { value: "curriculum", label: pick(locale, "পাঠ্যক্রম", "Curriculum"), icon: BookOpen, count: c.itemCount || undefined },
    {
      value: "instructors",
      label: c.instructors.length === 1 ? pick(locale, "ইন্সট্রাক্টর", "Instructor") : pick(locale, "ইন্সট্রাক্টরগণ", "Instructors"),
      icon: Users,
      count: c.instructors.length || undefined,
    },
    { value: "reviews", label: pick(locale, "রিভিউ", "Reviews"), icon: Star, count: c.rating?.count || undefined },
    { value: "qa", label: pick(locale, "প্রশ্নোত্তর", "Q&A"), icon: MessageSquare },
  ];

  return (
    <FullWidth className="pb-28 lg:pb-16">
      <div className="relative">
        {c.access.state === "STAFF" ? <StaffBanner course={c} /> : null}
        <CourseHero course={c} previewItem={firstPreview} onPreview={setPreview} />

        <div className="sticky top-header z-30 border-b border-border bg-background/95 backdrop-blur-md">
          <div className="mx-auto max-w-[1200px] px-4 py-2.5 sm:px-6">
            <div className="lg:pr-[396px]">
              <nav aria-label="Course sections" className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                {tabs.map((t) => {
                  const Icon = t.icon;
                  const isActive = active === t.value;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => go(t.value)}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <Icon className="size-3.5" aria-hidden />
                      <span>{t.label}</span>
                      {t.count !== undefined ? (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums leading-none",
                            isActive ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground",
                          )}
                        >
                          {t.count}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="space-y-12 pt-8 lg:pr-[396px]">
            <section id="overview" className="scroll-mt-[calc(var(--header-height)+64px)]" aria-labelledby="overview-title">
              <h2 id="overview-title" className="sr-only">
                {pick(locale, "সারসংক্ষেপ", "Overview")}
              </h2>
              <CourseOverview course={c} />
            </section>

            <section id="curriculum" className="scroll-mt-[calc(var(--header-height)+64px)]" aria-labelledby="curriculum-title">
              <h2 id="curriculum-title" className="mb-4 flex items-center gap-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-foreground">
                <BookOpen className="size-5 text-primary" aria-hidden />
                {pick(locale, "কোর্স পাঠ্যক্রম", "Course Curriculum")}
              </h2>
              <Curriculum sections={c.sections} onPreview={setPreview} />
            </section>

            <section id="instructors" className="scroll-mt-[calc(var(--header-height)+64px)]" aria-labelledby="instructors-title">
              <h2 id="instructors-title" className="mb-4 flex items-center gap-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-foreground">
                <Users className="size-5 text-primary" aria-hidden />
                {c.instructors.length === 1 ? pick(locale, "আপনার ইন্সট্রাক্টর", "Your instructor") : pick(locale, "আপনার ইন্সট্রাক্টরগণ", "Your instructors")}
              </h2>
              <CourseInstructors instructors={c.instructors} />
            </section>

            <section id="reviews" className="scroll-mt-[calc(var(--header-height)+64px)]" aria-labelledby="reviews-title">
              <h2 id="reviews-title" className="mb-5 flex items-center gap-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-foreground">
                <Star className="size-5 text-primary" aria-hidden />
                {pick(locale, "রিভিউ", "Reviews")}
              </h2>
              <CourseReviews course={c} />
            </section>

            <section id="qa" className="scroll-mt-[calc(var(--header-height)+64px)]" aria-labelledby="qa-title">
              <h2 id="qa-title" className="mb-4 flex items-center gap-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-foreground">
                <MessageSquare className="size-5 text-primary" aria-hidden />
                {pick(locale, "প্রশ্নোত্তর", "Q&A")}
              </h2>
              <CourseQa course={c} />
            </section>

            <RelatedCourses course={c} />
          </div>
        </div>

        {/* The sticky purchase card rides in the right column from lg. */}
        <div className="pointer-events-none absolute inset-0 z-40 hidden lg:block">
          <div className="relative mx-auto h-full max-w-[1200px] px-6">
            <aside className="pointer-events-auto absolute bottom-0 right-6 top-8 w-[360px]" aria-label={pick(locale, "এই কোর্সটি নিন", "Get this course")}>
              <div className="sticky top-[calc(var(--header-height)+20px)]">
                <PurchaseCard course={c} currency={currency} onToggleSave={onSave} />
              </div>
            </aside>
          </div>
        </div>
      </div>

      <PurchaseBar course={c} currency={currency} />
      <PreviewDialog item={preview} courseTitle={c.title} onOpenChange={(o) => !o && setPreview(null)} />
    </FullWidth>
  );
}

function StaffBanner({ course }: { course: CourseDetail }) {
  const { locale } = useLocale();
  const draft = course.status !== "PUBLISHED";
  return (
    <div className="border-b border-border bg-warning-soft text-warning-soft-foreground" role="status" data-testid="staff-banner">
      <div className="mx-auto flex max-w-[1200px] items-center gap-2 px-4 py-2.5 text-[13.5px] sm:px-6">
        <Eye className="size-4 shrink-0" aria-hidden />
        {draft
          ? pick(
              locale,
              `স্টাফ প্রিভিউ। এই কোর্সটি ${course.status === "ARCHIVED" ? "আর্কাইভ করা" : "অপ্রকাশিত"}, তাই শুধুমাত্র টিম ও অ্যাডমিনরা এই পেজটি দেখতে পাবেন।`,
              `Staff preview. This course is ${course.status === "ARCHIVED" ? "archived" : "not published"}, so only its team and admins can see this page.`,
            )
          : pick(
              locale,
              "আপনি এই কোর্সের টিমে আছেন। শিক্ষার্থীরা এখানে মূল্য এবং এনরোল বাটন দেখবে।",
              "You are on this course's team. Learners see the price and enroll button here.",
            )}
      </div>
    </div>
  );
}

function CoursePageSkeleton() {
  return (
    <main id="main" aria-busy className="min-w-0">
      <div className="border-b border-border bg-ground-2">
        <div className="mx-auto max-w-[1200px] space-y-4 px-4 pb-12 pt-9 sm:px-6 lg:pr-[424px]">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-11 w-4/5" />
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <div className="mx-auto max-w-[1200px] px-4 pt-10 sm:px-6 lg:pr-[424px]">
        <SkeletonText lines={6} />
      </div>
    </main>
  );
}
