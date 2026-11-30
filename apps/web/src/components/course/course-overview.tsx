"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Check,
  ClipboardCheck,
  Clock,
  Globe,
  Layers,
  ListChecks,
  Target,
} from "lucide-react";
import type { CourseDetail } from "@open-lms/types";
import { api } from "@/lib/api";
import { catalogHref } from "@/lib/catalog-filters";
import { useDisplayCurrency } from "@/lib/currency";
import { formatDuration, languageName, levelLabel } from "@/lib/duration";
import { formatNumber, pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import { CourseCard } from "./course-card";

export function CourseOverview({ course: c }: { course: CourseDetail }) {
  const [expandedDesc, setExpandedDesc] = useState(false);
  const { locale } = useLocale();
  const longDesc = c.descriptionHtml.length > 750;

  const highlights = [
    c.durationSeconds > 0 ? { icon: Clock, label: pick(locale, "সময়কাল", "Duration"), value: formatDuration(c.durationSeconds, { locale }) } : null,
    c.itemCount > 0
      ? {
          icon: BookOpen,
          label: pick(locale, "মোট লেসন", "Total lessons"),
          value: pick(locale, `${formatNumber(c.itemCount, "bn")}টি আইটেম`, `${c.itemCount} ${c.itemCount === 1 ? "item" : "items"}`),
        }
      : null,
    c.counts.quizzes > 0
      ? {
          icon: ListChecks,
          label: pick(locale, "কুইজ", "Quizzes"),
          value: pick(locale, `${formatNumber(c.counts.quizzes, "bn")}টি কুইজ`, `${c.counts.quizzes} ${c.counts.quizzes === 1 ? "quiz" : "quizzes"}`),
        }
      : null,
    c.counts.assignments > 0
      ? {
          icon: ClipboardCheck,
          label: pick(locale, "প্রজেক্ট", "Projects"),
          value: pick(locale, `${formatNumber(c.counts.assignments, "bn")}টি প্রজেক্ট`, `${c.counts.assignments} ${c.counts.assignments === 1 ? "project" : "projects"}`),
        }
      : null,
    c.certificateEnabled ? { icon: Award, label: pick(locale, "সার্টিফিকেট", "Certificate"), value: pick(locale, "কোর্স শেষে অন্তর্ভুক্ত", "Included on completion") } : null,
    { icon: Globe, label: pick(locale, "ভাষা", "Language"), value: languageName(c.language, locale) },
    { icon: BarChart3, label: pick(locale, "দক্ষতার স্তর", "Skill level"), value: levelLabel(c.level, locale) },
  ].filter((x): x is NonNullable<typeof x> => !!x);

  return (
    <div className="space-y-8">
      {c.outcomes.length ? (
        <section
          className="rounded-card border border-primary/15 bg-primary-soft/55 p-6"
          aria-labelledby="outcomes-heading"
        >
          <h3 id="outcomes-heading" className="flex items-center gap-2 font-display text-[19px] font-semibold tracking-[-0.01em] text-foreground">
            <Target className="size-5 text-primary" aria-hidden />
            {pick(locale, "যা যা শিখবেন", "What you will learn")}
          </h3>
          <ul className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2" data-testid="course-outcomes">
            {c.outcomes.map((o) => (
              <li key={o} className="flex items-start gap-2.5 text-[14.5px] leading-relaxed text-foreground">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <span>{o}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {c.descriptionHtml ? (
        <section aria-labelledby="about-heading">
          <h3 id="about-heading" className="flex items-center gap-2 font-display text-[20px] font-semibold tracking-[-0.01em] text-foreground">
            <BookOpen className="size-5 text-primary" aria-hidden />
            {pick(locale, "কোর্স সম্পর্কে", "About this course")}
          </h3>
          <div className={!expandedDesc && longDesc ? "relative mt-3 max-h-[260px] overflow-hidden" : "mt-3"}>
            {/* Sanitized on the server (renderAuthored). */}
            <div className="lms-prose" dangerouslySetInnerHTML={{ __html: c.descriptionHtml }} />
            {!expandedDesc && longDesc ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-background to-transparent" />
            ) : null}
          </div>
          {longDesc ? (
            <button
              type="button"
              onClick={() => setExpandedDesc((v) => !v)}
              className="mt-2 text-[13.5px] font-semibold text-link hover:underline"
            >
              {expandedDesc ? pick(locale, "কম দেখুন", "Show less") : pick(locale, "আরও দেখুন", "Show more")}
            </button>
          ) : null}
        </section>
      ) : null}

      {c.prerequisites.length || highlights.length ? (
        <div className="grid gap-5 md:grid-cols-2">
          {c.prerequisites.length ? (
            <section className="rounded-card border border-border bg-card p-5 shadow-card" aria-labelledby="prereq-heading">
              <h3 id="prereq-heading" className="flex items-center gap-2 font-display text-[17px] font-semibold text-foreground">
                <Layers className="size-4 text-primary" aria-hidden />
                {pick(locale, "পূর্বশর্ত", "Prerequisites")}
              </h3>
              <ul className="mt-3.5 space-y-2.5">
                {c.prerequisites.map((p) => (
                  <li key={p} className="flex items-start gap-2.5 text-[14px] leading-relaxed text-foreground">
                    <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {highlights.length ? (
            <section className="rounded-card border border-border bg-card p-5 shadow-card" aria-labelledby="highlights-heading">
              <h3 id="highlights-heading" className="flex items-center gap-2 font-display text-[17px] font-semibold text-foreground">
                <Award className="size-4 text-primary" aria-hidden />
                {pick(locale, "কোর্সের বিশেষত্ব", "Course highlights")}
              </h3>
              <dl className="mt-3.5 divide-y divide-border/70">
                {highlights.map((h) => {
                  const Icon = h.icon;
                  return (
                    <div key={h.label} className="flex items-center justify-between gap-3 py-2 text-[13.5px] first:pt-0 last:pb-0">
                      <dt className="flex items-center gap-2 text-muted-foreground">
                        <Icon className="size-3.5 text-primary" aria-hidden />
                        {h.label}
                      </dt>
                      <dd className="font-semibold text-foreground">{h.value}</dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function RelatedCourses({ course }: { course: CourseDetail }) {
  const category = course.categories[0]?.slug;
  const { currency } = useDisplayCurrency();
  const { locale } = useLocale();
  const q = useQuery({
    queryKey: qk.catalog({ category, limit: 4, currency }),
    queryFn: () => api().catalog.courses({ category, limit: 4, currency }),
    enabled: !!category,
  });

  const items = (q.data?.items ?? []).filter((item) => item.id !== course.id).slice(0, 3);
  if (!items.length) return null;

  return (
    <section aria-labelledby="related-heading" className="pt-4">
      <div className="flex items-center justify-between gap-4">
        <h2 id="related-heading" className="flex items-center gap-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-foreground">
          <Layers className="size-5 text-primary" aria-hidden />
          {pick(locale, "সম্পর্কিত কোর্সসমূহ", "Related courses")}
        </h2>
        {category ? (
          <Link
            href={catalogHref({ category })}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3.5 py-1.5 text-[13px] font-semibold text-link transition-colors hover:bg-muted"
          >
            {pick(locale, "আরও দেখুন", "View more")}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        ) : null}
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <CourseCard key={item.id} course={item} />
        ))}
      </div>
    </section>
  );
}
