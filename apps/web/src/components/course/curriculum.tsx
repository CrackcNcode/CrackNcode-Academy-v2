"use client";

import { useState } from "react";
import { ChevronDown, ClipboardCheck, Eye, FileText, FileType2, ListChecks, Lock, PlayCircle } from "lucide-react";
import type { CurriculumItemPublic, CurriculumSectionPublic } from "@open-lms/types";
import { Badge, cn } from "@open-lms/ui";
import { clock, formatDuration } from "@/lib/duration";
import { formatNumber, pick, useLocale, type Locale } from "@/lib/i18n";

function ItemIcon({ item }: { item: CurriculumItemPublic }) {
  const cls = cn("size-4 shrink-0", item.isPreview ? "text-primary" : "text-subtle-foreground");
  if (item.kind === "QUIZ") return <ListChecks className={cls} aria-hidden />;
  if (item.kind === "ASSIGNMENT") return <ClipboardCheck className={cls} aria-hidden />;
  if (item.lectureKind === "ARTICLE") return <FileText className={cls} aria-hidden />;
  if (item.lectureKind === "PDF") return <FileType2 className={cls} aria-hidden />;
  return <PlayCircle className={cls} aria-hidden />;
}

function kindLabel(item: CurriculumItemPublic, locale: Locale): string {
  if (item.kind === "QUIZ") return pick(locale, "কুইজ", "Quiz");
  if (item.kind === "ASSIGNMENT") return pick(locale, "প্রজেক্ট", "Project");
  if (item.lectureKind === "ARTICLE") return pick(locale, "আর্টিকেল", "Article");
  if (item.lectureKind === "PDF") return "PDF";
  return pick(locale, "ভিডিও", "Video");
}

/** The public curriculum: sections that open and close, item counts and lengths, previews. */
export function Curriculum({ sections, onPreview }: { sections: CurriculumSectionPublic[]; onPreview: (item: CurriculumItemPublic) => void }) {
  const { locale } = useLocale();
  const [open, setOpen] = useState<Set<string>>(() => new Set(sections.slice(0, 1).map((s) => s.id)));
  const allOpen = sections.length > 0 && sections.every((s) => open.has(s.id));
  const items = sections.reduce((n, s) => n + s.items.length, 0);
  const total = sections.reduce((n, s) => n + s.durationSeconds, 0);
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (!sections.length) {
    return (
      <div className="rounded-card border border-border bg-card p-6 text-[14.5px] text-muted-foreground">
        {pick(locale, "পাঠ্যক্রমটি প্রস্তুত করা হচ্ছে।", "The curriculum is being prepared.")}
      </div>
    );
  }

  return (
    <div data-testid="curriculum">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13.5px] font-medium text-muted-foreground">
          {[
            pick(locale, `${formatNumber(sections.length, "bn")}টি সেকশন`, `${sections.length} ${sections.length === 1 ? "section" : "sections"}`),
            pick(locale, `${formatNumber(items, "bn")}টি লেসন`, `${items} ${items === 1 ? "lesson" : "lessons"}`),
            total > 0 ? pick(locale, `মোট ${formatDuration(total, { locale })}`, `${formatDuration(total)} total length`) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <button
          type="button"
          className="rounded-sm text-[13.5px] font-semibold text-link transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => setOpen(allOpen ? new Set() : new Set(sections.map((s) => s.id)))}
          data-testid="curriculum-expand"
        >
          {allOpen ? pick(locale, "সব গুটিয়ে রাখুন", "Collapse all") : pick(locale, "সবগুলো দেখুন", "Expand all")}
        </button>
      </div>

      <div className="overflow-hidden rounded-card border border-border bg-card shadow-card divide-y divide-border">
        {sections.map((s, si) => {
          const isOpen = open.has(s.id);
          const panelId = `section-${s.id}`;
          return (
            <div key={s.id}>
              <h3>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggle(s.id)}
                  className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-ground-2/60 focus-visible:outline-none focus-visible:bg-ground-2/80 sm:px-5"
                  data-testid="curriculum-section"
                >
                  <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", isOpen && "rotate-180")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11.5px] font-semibold uppercase tracking-[0.08em] text-subtle-foreground">
                      {pick(locale, `সেকশন ${formatNumber(si + 1, "bn")}`, `Section ${si + 1}`)}
                    </span>
                    <span className="mt-0.5 block font-display text-[16px] font-semibold leading-snug text-foreground">
                      {s.title}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12.5px] tabular-nums text-muted-foreground">
                    {pick(locale, `${formatNumber(s.items.length, "bn")}টি আইটেম`, `${s.items.length} ${s.items.length === 1 ? "item" : "items"}`)}
                    {s.durationSeconds > 0 ? ` · ${formatDuration(s.durationSeconds, { locale })}` : ""}
                  </span>
                </button>
              </h3>
              {isOpen ? (
                <ul id={panelId} className="divide-y divide-border/60 border-t border-border bg-background/60">
                  {s.items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 px-4 py-3 text-[14px] sm:px-5 sm:pl-12">
                      <ItemIcon item={item} />
                      <span className="sr-only">{kindLabel(item, locale)}:</span>
                      {item.isPreview ? (
                        <button
                          type="button"
                          onClick={() => onPreview(item)}
                          className="min-w-0 flex-1 truncate text-left font-medium text-link transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                          data-testid="curriculum-preview"
                        >
                          {item.title}
                        </button>
                      ) : (
                        <span className="min-w-0 flex-1 truncate text-foreground">{item.title}</span>
                      )}
                      <span className="hidden shrink-0 text-[12px] text-subtle-foreground sm:inline">
                        {kindLabel(item, locale)}
                      </span>
                      {item.isPreview ? (
                        <button
                          type="button"
                          onClick={() => onPreview(item)}
                          className="shrink-0"
                          aria-label={pick(locale, `প্রিভিউ: ${item.title}`, `Preview ${item.title}`)}
                        >
                          <Badge tone="primary" className="gap-1">
                            <Eye className="size-3" aria-hidden />
                            {pick(locale, "প্রিভিউ", "Preview")}
                          </Badge>
                        </button>
                      ) : (
                        <Lock className="size-3.5 shrink-0 text-subtle-foreground" aria-label={pick(locale, "লক করা", "Locked")} />
                      )}
                      {item.durationSeconds > 0 ? (
                        <span className="w-12 shrink-0 text-right text-[12.5px] tabular-nums text-subtle-foreground">
                          {clock(item.durationSeconds)}
                        </span>
                      ) : (
                        <span className="w-12 shrink-0" />
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
