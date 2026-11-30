"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bookmark, ChevronDown, ChevronRight, ClipboardList, FileText, Layers, ListChecks, Lock, PlayCircle, File as FileIcon } from "lucide-react";
import type { BundleCard, Classroom, ClassroomItem } from "@open-lms/types";
import { Badge, cn } from "@open-lms/ui";
import { ProgressRing } from "@/components/course/progress-line";
import { api } from "@/lib/api";
import { canOpen, itemKindLabel, itemStatusLabel, patchItem, ringPercent } from "@/lib/classroom/curriculum";
import { formatDuration } from "@/lib/duration";
import { formatNumber, pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import { learnHref, useClassroom } from "./classroom-context";

export function KindIcon({ item, className }: { item: Pick<ClassroomItem, "kind" | "lectureKind">; className?: string }) {
  const Icon = item.kind === "QUIZ" ? ListChecks : item.kind === "ASSIGNMENT" ? ClipboardList : item.lectureKind === "ARTICLE" ? FileText : item.lectureKind === "PDF" ? FileIcon : PlayCircle;
  return <Icon className={cn("size-4 shrink-0", className)} aria-hidden />;
}

/** Bookmarks flip instantly in the classroom cache and roll back on failure. */
export function useBookmark(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, on }: { itemId: string; on: boolean }) => (on ? api().learn.bookmark(itemId) : api().learn.unbookmark(itemId)),
    onMutate: async ({ itemId, on }) => {
      await qc.cancelQueries({ queryKey: qk.classroom(slug) });
      const prev = qc.getQueryData<Classroom>(qk.classroom(slug));
      qc.setQueryData<Classroom>(qk.classroom(slug), (c) => (c ? patchItem(c, itemId, (i) => ({ ...i, bookmarked: on })) : c));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.classroom(slug), ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.myBookmarks }),
  });
}

/** The curriculum in its own card: sections fold, the open item is marked "Now Playing" and scrolled into view. */
export function CurriculumPanel({
  onNavigate,
  bundles = [],
}: {
  onNavigate?: () => void;
  bundles?: BundleCard[];
}) {
  const { slug, classroom, itemId } = useClassroom();
  const { locale } = useLocale();
  const currentSection = classroom.sections.find((s) => s.items.some((i) => i.id === itemId))?.id;
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(classroom.sections.map((s, i) => [s.id, s.id === currentSection || (!currentSection && i === 0)])));
  const bookmark = useBookmark(slug);
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (currentSection) setOpen((o) => (o[currentSection] ? o : { ...o, [currentSection]: true }));
  }, [currentSection]);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [itemId]);

  const e = classroom.enrollment;
  const percent = e?.progressPercent ?? 0;

  return (
    <div className="space-y-4">
      <nav
        aria-label={pick(locale, "কোর্স কন্টেন্ট", "Course content")}
        data-testid="classroom-curriculum"
        className="overflow-hidden rounded-card border border-border bg-card shadow-card"
      >
        <div className="border-b border-border px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-[17px] font-semibold tracking-[-0.01em] text-foreground">
              {pick(locale, "কোর্স কন্টেন্ট", "Course content")}
            </h2>
            {e ? (
              <span className="text-[12px] font-semibold tabular-nums text-muted-foreground">
                {percent >= 100 ? pick(locale, "সম্পন্ন", "Completed") : `${formatNumber(percent, locale)}%`}
              </span>
            ) : null}
          </div>
          {classroom.role === "STAFF" ? (
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              {pick(locale, "স্টাফ ভিউ: অগ্রগতি সংরক্ষিত হচ্ছে না।", "Staff view: progress is not recorded.")}
            </p>
          ) : classroom.role === "PREVIEW" ? (
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              {pick(locale, "প্রিভিউ: সব লেসন দেখতে এনরোল করুন।", "Preview: enroll to open every lesson.")}
            </p>
          ) : e ? (
            <div className="mt-2.5 flex items-center gap-2" data-testid="classroom-progress">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ground-2" role="progressbar" aria-label={pick(locale, "কোর্সের অগ্রগতি", "Course progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                <div className={percent >= 100 ? "h-full rounded-full bg-success transition-[width] duration-500" : "h-full rounded-full bg-primary transition-[width] duration-500"} style={{ width: `${percent}%` }} />
              </div>
              <span className="shrink-0 text-[11.5px] tabular-nums text-muted-foreground">
                {formatNumber(e.completedItems, locale)}/{formatNumber(e.totalItems, locale)}
              </span>
            </div>
          ) : null}
        </div>

        <div className="divide-y divide-border">
          {classroom.sections.map((section, si) => {
            const isOpen = !!open[section.id];
            const duration = section.items.reduce((n, i) => n + i.durationSeconds, 0);
            return (
              <section key={section.id}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`sec-${section.id}`}
                  onClick={() => setOpen((o) => ({ ...o, [section.id]: !isOpen }))}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50"
                  data-testid="curriculum-section"
                >
                  <p className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-foreground">
                    {si + 1}. {section.title}
                  </p>
                  <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                    {pick(
                      locale,
                      `${formatNumber(section.completedCount, "bn")}/${formatNumber(section.items.length, "bn")}`,
                      `${section.completedCount} of ${section.items.length}`,
                    )}
                    {duration > 0 ? ` · ${formatDuration(duration, { locale })}` : ""}
                  </span>
                  <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", isOpen && "rotate-180")} aria-hidden />
                </button>
                {isOpen ? (
                  <ul id={`sec-${section.id}`} className="space-y-1 px-2 pb-2.5">
                    {section.items.map((item) => {
                      const active = item.id === itemId;
                      const openable = canOpen(classroom.role, item);
                      const status = itemStatusLabel(item, locale);
                      const meta = [itemKindLabel(item, locale), item.durationSeconds > 0 ? formatDuration(item.durationSeconds, { locale }) : null, status].filter(Boolean).join(" · ");
                      return (
                        <li key={item.id} className="group/row relative">
                          {openable ? (
                            <Link
                              ref={active ? activeRef : undefined}
                              href={learnHref(slug, item.id)}
                              onClick={onNavigate}
                              aria-current={active ? "page" : undefined}
                              className={cn(
                                "relative flex items-center gap-3 rounded-lg px-3 py-2.5 pr-10 transition-colors",
                                active
                                  ? "border border-primary/20 bg-primary-soft/80"
                                  : "hover:bg-muted/60",
                              )}
                              data-testid="curriculum-item"
                            >
                              {active ? <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-r bg-primary" /> : null}
                              {ringPercent(item) >= 100 ? (
                                <ProgressRing percent={ringPercent(item)} className="shrink-0" />
                              ) : (
                                <span
                                  className={cn(
                                    "flex size-7 shrink-0 items-center justify-center rounded-full border",
                                    active
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-border bg-background text-subtle-foreground",
                                  )}
                                >
                                  <KindIcon item={item} className="size-3.5" />
                                </span>
                              )}
                              <span className="min-w-0 flex-1">
                                <span className={cn("block truncate text-[13.5px] leading-snug", active ? "font-semibold text-foreground" : "font-medium text-foreground")}>
                                  {item.title}
                                </span>
                                <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                                  {meta}
                                </span>
                              </span>
                              {active ? (
                                <Badge tone="primary" className="shrink-0 text-[10.5px] font-semibold">
                                  {pick(locale, "এখন চলছে", "Now Playing")}
                                </Badge>
                              ) : null}
                            </Link>
                          ) : (
                            <div className="flex items-center gap-3 rounded-lg px-3 py-2.5 pr-10 text-muted-foreground" aria-disabled>
                              <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-background text-subtle-foreground">
                                <Lock className="size-3.5" aria-hidden />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[13.5px] leading-snug">{item.title}</span>
                                <span className="mt-0.5 block text-[11.5px]">{meta}</span>
                              </span>
                            </div>
                          )}
                          {openable && classroom.role !== "PREVIEW" && !active ? (
                            <button
                              type="button"
                              onClick={() => bookmark.mutate({ itemId: item.id, on: !item.bookmarked })}
                              aria-pressed={item.bookmarked}
                              aria-label={item.bookmarked ? pick(locale, `বুকমার্ক সরান: ${item.title}`, `Remove bookmark: ${item.title}`) : pick(locale, `বুকমার্ক করুন: ${item.title}`, `Bookmark: ${item.title}`)}
                              title={item.bookmarked ? pick(locale, "বুকমার্ক সরান", "Remove bookmark") : pick(locale, "বুকমার্ক করুন", "Bookmark")}
                              className={cn(
                                "absolute right-2 top-1/2 -translate-y-1/2 inline-flex size-7 items-center justify-center rounded-full text-muted-foreground transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100",
                                item.bookmarked ? "opacity-100" : "opacity-100 lg:opacity-0 lg:group-hover/row:opacity-100",
                              )}
                              data-testid="curriculum-bookmark"
                            >
                              <Bookmark className={cn("size-3.5", item.bookmarked && "fill-current text-primary")} />
                            </button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </section>
            );
          })}
        </div>
      </nav>

      {bundles.length > 0 ? (
        <div className="rounded-card border border-border bg-card p-4 shadow-card" data-testid="classroom-bundles">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
            {pick(locale, "বান্ডেলেও পাওয়া যায়", "Also in a bundle")}
          </p>
          <ul className="mt-2.5 space-y-2">
            {bundles.map((b) => (
              <li key={b.id}>
                <Link
                  href={`/bundles/${encodeURIComponent(b.slug)}`}
                  className="flex items-center gap-3 rounded-lg border border-border/70 bg-background p-2.5 transition-colors hover:border-primary/30 hover:bg-ground-2/60"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                    <Layers className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold text-foreground">{b.title}</span>
                    <span className="block text-[12px] text-muted-foreground">
                      {pick(locale, `${formatNumber(b.courseCount, "bn")}টি কোর্স`, `${b.courseCount} ${b.courseCount === 1 ? "course" : "courses"}`)}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
