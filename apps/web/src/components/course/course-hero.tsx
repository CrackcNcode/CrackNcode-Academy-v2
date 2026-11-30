"use client";

import Link from "next/link";
import { BarChart3, BookOpen, Calendar, ChevronRight, Clock, Globe, Play, Users } from "lucide-react";
import type { CourseDetail, CurriculumItemPublic } from "@open-lms/types";
import { Badge } from "@open-lms/ui";
import { UserAvatar, instructorHref } from "@/components/common/user-bits";
import { catalogHref } from "@/lib/catalog-filters";
import { clock, formatDuration, languageName, levelLabel } from "@/lib/duration";
import { formatDate, formatNumber, pick, useLocale } from "@/lib/i18n";
import { CourseCover } from "./course-cover";
import { RatingLine } from "./stars";

export function CourseHero({
  course: c,
  previewItem,
  onPreview,
}: {
  course: CourseDetail;
  previewItem: CurriculumItemPublic | null;
  onPreview: (item: CurriculumItemPublic) => void;
}) {
  const { locale } = useLocale();
  const cat = c.categories[0];
  const updatedLabel = formatDate(c.updatedAt, locale, {
    month: "long",
    year: "numeric",
  });

  return (
    <section className="border-b border-border bg-ground-2/70">
      <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-6 sm:px-6 lg:pb-10 lg:pt-8">
        <div className="animate-rise lg:pr-[396px]">
          <nav aria-label={pick(locale, "ব্রেডক্রাম্ব", "Breadcrumb")} className="mb-4 text-[13px] text-muted-foreground">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/courses" className="transition-colors hover:text-foreground">
                  {pick(locale, "সব কোর্স", "Courses")}
                </Link>
              </li>
              {cat ? (
                <>
                  <ChevronRight className="size-3.5 text-subtle-foreground" aria-hidden />
                  <li>
                    <Link
                      href={catalogHref({ category: cat.slug })}
                      className="font-semibold text-primary transition-colors hover:underline"
                    >
                      {cat.name}
                    </Link>
                  </li>
                </>
              ) : null}
            </ol>
          </nav>

          <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_270px]">
            {/* Left: Course Info */}
            <div className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {cat ? (
                  <Badge tone="primary" className="font-semibold">
                    {cat.name}
                  </Badge>
                ) : null}
                {c.accessMode === "FREE" ? <Badge tone="success">{pick(locale, "ফ্রি", "Free")}</Badge> : null}
              </div>

              <h1
                className="text-balance font-display text-[28px] font-bold leading-[1.12] tracking-[-0.025em] text-foreground sm:text-[36px] lg:text-[38px]"
                data-testid="course-title"
              >
                {c.title}
              </h1>

              {c.subtitle ? (
                <p className="mt-3 text-[15.5px] leading-relaxed text-muted-foreground sm:text-[16px]">
                  {c.subtitle}
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2 text-[12.5px] font-medium text-foreground">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 shadow-xs">
                  <BarChart3 className="size-3.5 text-subtle-foreground" aria-hidden />
                  {levelLabel(c.level, locale)}
                </span>
                {c.durationSeconds > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 tabular-nums shadow-xs">
                    <Clock className="size-3.5 text-subtle-foreground" aria-hidden />
                    {formatDuration(c.durationSeconds, { locale })}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 tabular-nums shadow-xs">
                  <BookOpen className="size-3.5 text-subtle-foreground" aria-hidden />
                  {pick(locale, `${formatNumber(c.itemCount, "bn")}টি লেসন`, `${c.itemCount} ${c.itemCount === 1 ? "lesson" : "lessons"}`)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 shadow-xs">
                  <Globe className="size-3.5 text-subtle-foreground" aria-hidden />
                  {languageName(c.language, locale)}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2.5 text-[13.5px]">
                {c.instructors.length ? (
                  <div className="flex items-center gap-2">
                    <span className="flex -space-x-2">
                      {c.instructors.slice(0, 3).map((i) => (
                        <UserAvatar key={i.id} user={i} size="xs" className="ring-2 ring-ground-2" />
                      ))}
                    </span>
                    <span className="text-muted-foreground">
                      {pick(locale, "ইন্সট্রাক্টর:", "By")}{" "}
                      {c.instructors.map((i, n) => (
                        <span key={i.id}>
                          {n > 0 ? ", " : null}
                          <Link
                            href={instructorHref(i.username)}
                            className="font-semibold text-foreground transition-colors hover:text-primary"
                          >
                            {i.displayName}
                          </Link>
                        </span>
                      ))}
                    </span>
                  </div>
                ) : null}

                <RatingLine rating={c.rating} />

                {c.enrollmentCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 tabular-nums text-muted-foreground">
                    <Users className="size-4 text-subtle-foreground" aria-hidden />
                    {pick(
                      locale,
                      `${formatNumber(c.enrollmentCount, "bn")} জন শিক্ষার্থী`,
                      `${c.enrollmentCount.toLocaleString()} ${c.enrollmentCount === 1 ? "learner" : "learners"}`,
                    )}
                  </span>
                ) : null}
              </div>

              <p className="mt-2.5 inline-flex items-center gap-1.5 text-[12.5px] text-subtle-foreground">
                <Calendar className="size-3.5" aria-hidden />
                {pick(locale, `আপডেট: ${updatedLabel}`, `Updated ${updatedLabel}`)}
              </p>
            </div>

            {/* Middle: Course Preview Thumbnail */}
            <div className="group relative overflow-hidden rounded-card border border-border bg-card shadow-card">
              <div className="transition-transform duration-300 group-hover:scale-[1.02]">
                <CourseCover src={c.coverUrl} title={c.title} seed={c.slug} kicker={cat?.name} />
              </div>
              <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-background/90 px-2.5 py-0.5 text-[11px] font-semibold text-foreground shadow-sm backdrop-blur-sm">
                {pick(locale, "কোর্স প্রিভিউ", "Course Preview")}
              </span>
              {c.durationSeconds > 0 ? (
                <span className="pointer-events-none absolute bottom-3 right-3 rounded-md bg-ink/85 px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-ink-foreground">
                  {previewItem && previewItem.durationSeconds > 0 ? clock(previewItem.durationSeconds) : formatDuration(c.durationSeconds, { locale })}
                </span>
              ) : null}
              {previewItem ? (
                <button
                  type="button"
                  onClick={() => onPreview(previewItem)}
                  aria-label={pick(locale, `প্রিভিউ দেখুন: ${previewItem.title}`, `Preview ${previewItem.title}`)}
                  className="absolute inset-0 flex items-center justify-center bg-ink/15 transition-colors hover:bg-ink/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex size-12 items-center justify-center rounded-full bg-card/95 text-primary shadow-lg transition-transform duration-200 group-hover:scale-110">
                    <Play className="ml-0.5 size-5 fill-current" aria-hidden />
                  </span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
