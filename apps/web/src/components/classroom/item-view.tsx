"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Bookmark, ChevronLeft, ChevronRight, Clock, Globe, Lock, PlayCircle } from "lucide-react";
import { isApiError } from "@open-lms/api-client";
import type { CourseDetail, ItemContent } from "@open-lms/types";
import { Badge, Button, EmptyState, Skeleton, cn } from "@open-lms/ui";
import { ErrorState } from "@/components/common/states";
import { courseHref } from "@/components/course/course-card";
import { api } from "@/lib/api";
import { itemKindLabel, neighbours } from "@/lib/classroom/curriculum";
import { useDisplayCurrency } from "@/lib/currency";
import { formatDuration, languageName } from "@/lib/duration";
import { useSaveCourse } from "@/lib/hooks/use-save-course";
import { pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import { findItem } from "@/lib/classroom/curriculum";
import { AssignmentPanel } from "./assignment-panel";
import { learnHref, useClassroom } from "./classroom-context";
import { ArticleLecture, PdfLecture } from "./lecture-doc";
import { LectureVideo } from "./lecture-video";
import { NotesPanel } from "./notes-panel";
import { OverviewPanel } from "./overview-panel";
import { QaPanel } from "./qa-panel";
import { QuizRunner } from "./quiz-runner";
import { ResourcesPanel } from "./resources-panel";

type Tab = "overview" | "notes" | "qa" | "resources";

export function ItemView({ itemId }: { itemId: string }) {
  const { slug, classroom } = useClassroom();
  const { locale } = useLocale();
  const query = useQuery({ queryKey: qk.item(itemId), queryFn: () => api().learn.item(itemId) });
  const flat = findItem(classroom.sections, itemId);

  if (query.isPending) return <ItemSkeleton kind={flat?.item.kind === "LECTURE" ? flat.item.lectureKind : null} />;
  if (query.isError) {
    const e = query.error;
    if (isApiError(e) && e.code === "COURSE_ACCESS_REQUIRED") {
      return (
        <EmptyState
          className="py-24"
          icon={<Lock />}
          title={pick(locale, "এই লেসনটি এনরোল করা শিক্ষার্থীদের জন্য", "This lesson is for enrolled learners")}
          description={pick(locale, "এটি খুলতে কোর্স পেজ থেকে এনরোল করুন।", "Enroll from the course page to open it.")}
          action={
            <Button asChild>
              <Link href={courseHref(slug)}>{pick(locale, "কোর্স পেজে যান", "Go to the course page")}</Link>
            </Button>
          }
        />
      );
    }
    return <ErrorState className="py-24" error={e} onRetry={() => void query.refetch()} />;
  }
  return <ItemLoaded key={itemId} content={query.data} />;
}

function ItemLoaded({ content }: { content: ItemContent }) {
  const { slug, classroom } = useClassroom();
  const { locale } = useLocale();
  const { currency } = useDisplayCurrency();
  const courseQ = useQuery({
    queryKey: qk.course(slug, currency),
    queryFn: () => api().catalog.course(slug, currency),
    staleTime: 60_000,
  });
  const courseDetail: CourseDetail | undefined = courseQ.data;
  const { toggle } = useSaveCourse();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const item = content.item;
  const { prev, next } = neighbours(classroom, item.id);
  const isLecture = content.kind === "LECTURE";
  const tabs: { value: Tab; label: string; count?: number | null }[] = [
    { value: "overview", label: pick(locale, "সারসংক্ষেপ", "Overview") },
    { value: "notes", label: pick(locale, "নোটস", "Notes") },
    { value: "qa", label: pick(locale, "প্রশ্নোত্তর", "Q&A") },
    ...(isLecture ? [{ value: "resources" as Tab, label: pick(locale, "রিসোর্স", "Resources"), count: content.resources.length || null }] : []),
  ];
  const raw = params?.get("tab") as Tab | null;
  const tab: Tab = raw && tabs.some((t) => t.value === raw) ? raw : "overview";
  const setTab = (t: Tab) => {
    const sp = new URLSearchParams(params?.toString());
    if (t === "overview") sp.delete("tab");
    else sp.set("tab", t);
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : (pathname ?? ""), { scroll: false });
  };
  const section = classroom.sections.find((s) => s.id === item.sectionId);
  const category = courseDetail?.categories[0];

  return (
    <div className="min-w-0 space-y-5 pb-12" data-testid="classroom-item" data-item-kind={content.kind}>
      {/* Protected video player / lesson content container — LectureVideo itself is untouched */}
      {content.kind === "LECTURE" ? (
        content.lecture.lectureKind === "VIDEO" ? (
          <LectureVideo content={content} lecture={content.lecture} prevItem={prev} nextItem={next} />
        ) : content.lecture.lectureKind === "ARTICLE" ? (
          <ArticleLecture content={content} html={content.lecture.html} />
        ) : (
          <PdfLecture content={content} pdf={content.lecture.pdf} />
        )
      ) : content.kind === "QUIZ" ? (
        <QuizRunner key={item.id} content={content} />
      ) : (
        <AssignmentPanel key={item.id} content={content} />
      )}

      {/* Below-the-player lesson metadata & navigation */}
      <div className="rounded-card border border-border bg-card p-5 shadow-card">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {category ? <Badge tone="primary">{category.name}</Badge> : null}
              {section ? <span className="text-[12.5px] font-medium text-muted-foreground">{section.title}</span> : null}
            </div>
            <h1 className="text-balance font-display text-[22px] font-bold leading-tight tracking-[-0.02em] text-foreground sm:text-[26px]" data-testid="classroom-item-title">
              {item.title}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-muted-foreground">
              {item.durationSeconds > 0 ? (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock className="size-3.5 text-subtle-foreground" aria-hidden />
                  {formatDuration(item.durationSeconds, { locale })}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1.5">
                <PlayCircle className="size-3.5 text-subtle-foreground" aria-hidden />
                {itemKindLabel(item, locale)}
              </span>
              {courseDetail?.language ? (
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="size-3.5 text-subtle-foreground" aria-hidden />
                  {languageName(courseDetail.language, locale)}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
            <div className="flex items-center gap-2">
              <Button asChild={!!prev} variant="outline" size="sm" disabled={!prev} aria-keyshortcuts="Alt+ArrowLeft" title={pick(locale, "পূর্ববর্তী (Alt + Left)", "Previous (Alt + Left)")}>
                {prev ? (
                  <Link href={learnHref(slug, prev.id)} data-testid="classroom-prev">
                    <ChevronLeft /> {pick(locale, "পূর্ববর্তী", "Previous")}
                  </Link>
                ) : (
                  <span>
                    <ChevronLeft /> {pick(locale, "পূর্ববর্তী", "Previous")}
                  </span>
                )}
              </Button>
              <Button asChild={!!next} variant="outline" size="sm" disabled={!next} aria-keyshortcuts="Alt+ArrowRight" title={pick(locale, "পরবর্তী (Alt + Right)", "Next (Alt + Right)")}>
                {next ? (
                  <Link href={learnHref(slug, next.id)} data-testid="classroom-next">
                    {pick(locale, "পরবর্তী", "Next")} <ChevronRight />
                  </Link>
                ) : (
                  <span>
                    {pick(locale, "পরবর্তী", "Next")} <ChevronRight />
                  </span>
                )}
              </Button>
            </div>
            {courseDetail?.viewer && !courseDetail.viewer.enrolled && classroom.role !== "STAFF" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => toggle(courseDetail)}
                aria-pressed={courseDetail.viewer.saved}
              >
                <Bookmark className={cn("mr-1.5 size-3.5", courseDetail.viewer.saved && "fill-current text-primary")} aria-hidden />
                {courseDetail.viewer.saved
                  ? pick(locale, "আমার শেখায় সংরক্ষিত", "Saved in My Learning")
                  : pick(locale, "আমার শেখায় যোগ করুন", "Add to My Learning")}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Lesson details tabs */}
      <div className="rounded-card border border-border bg-card p-5 shadow-card">
        <nav aria-label={pick(locale, "লেসন সেকশন", "Lesson sections")} className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-border pb-3">
          {tabs.map((t) => {
            const isActive = tab === t.value;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => setTab(t.value)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <span>{t.label}</span>
                {t.count ? (
                  <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] leading-none", isActive ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground")}>
                    {t.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="pt-5" role="tabpanel" aria-label={tabs.find((t) => t.value === tab)?.label}>
          {tab === "overview" ? <OverviewPanel content={content} /> : null}
          {tab === "notes" ? <NotesPanel itemId={item.id} isVideo={isLecture && content.lecture.lectureKind === "VIDEO"} /> : null}
          {tab === "qa" ? <QaPanel itemId={item.id} /> : null}
          {tab === "resources" && isLecture ? <ResourcesPanel resources={content.resources} /> : null}
        </div>
      </div>
    </div>
  );
}

function ItemSkeleton({ kind }: { kind: string | null | undefined }) {
  return (
    <div className="min-w-0 space-y-5" aria-busy="true">
      {kind === "VIDEO" || !kind ? <Skeleton className="aspect-video w-full rounded-card" /> : <Skeleton className="h-[420px] w-full rounded-card" />}
      <Skeleton className="h-32 w-full rounded-card" />
      <Skeleton className="h-48 w-full rounded-card" />
    </div>
  );
}
