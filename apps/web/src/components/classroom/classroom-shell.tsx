"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Award, ChevronRight, ListTree, Lock, PlayCircle } from "lucide-react";
import { isApiError } from "@open-lms/api-client";
import { Badge, Button, DialogTitle, EmptyState, IconButton, Sheet, SheetContent, Skeleton } from "@open-lms/ui";
import { courseHref } from "@/components/course/course-card";
import { ErrorState } from "@/components/common/states";
import { RequireAuth } from "@/components/common/require-auth";
import { Header } from "@/components/shell/header";
import type { VideoPlayerHandle } from "@/components/player/video-player";
import { api } from "@/lib/api";
import { findItem, itemKindLabel, neighbours } from "@/lib/classroom/curriculum";
import { useDisplayCurrency } from "@/lib/currency";
import { pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import { ClassroomProvider, learnHref, useClassroom, type ClassroomContextValue } from "./classroom-context";
import { CompletionBanner } from "./completion";
import { CurriculumPanel } from "./curriculum-panel";

export function ClassroomShell({ slug, children }: { slug: string; children: ReactNode }) {
  return (
    <RequireAuth>
      <ClassroomLoader slug={slug}>{children}</ClassroomLoader>
    </RequireAuth>
  );
}

function ClassroomLoader({ slug, children }: { slug: string; children: ReactNode }) {
  const { locale } = useLocale();
  const params = useParams<{ itemId?: string }>();
  const itemId = params?.itemId ? decodeURIComponent(params.itemId) : null;
  const query = useQuery({ queryKey: qk.classroom(slug), queryFn: () => api().learn.classroom(slug), staleTime: 60_000 });
  const { currency } = useDisplayCurrency();
  const courseQ = useQuery({
    queryKey: qk.course(slug, currency),
    queryFn: () => api().catalog.course(slug, currency),
    staleTime: 60_000,
    enabled: !!query.data,
  });
  const player = useRef<VideoPlayerHandle | null>(null);
  const [finished, setFinished] = useState<{ serial: string | null } | null>(null);
  const [sheet, setSheet] = useState(false);
  const openCurriculum = useCallback(() => setSheet(true), []);

  const value = useMemo<ClassroomContextValue | null>(
    () => (query.data ? { slug, classroom: query.data, itemId, player, finished, setFinished, openCurriculum } : null),
    [query.data, slug, itemId, finished, openCurriculum],
  );

  if (query.isPending) return <ShellSkeleton />;
  if (query.isError || !value) return <ClassroomBlocked slug={slug} error={query.error} onRetry={() => void query.refetch()} />;

  const bundles = courseQ.data?.bundles ?? [];

  return (
    <ClassroomProvider value={value}>
      <div className="flex min-h-dvh flex-col bg-background">
        <a href="#main" className="sr-only z-[100] rounded-md bg-card px-3 py-2 font-semibold focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
          {pick(locale, "লেসনে যান", "Skip to lesson")}
        </a>
        <Header />
        <KeyboardNav />

        <div className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-4 sm:px-6 sm:py-5">
          <SubHeader />

          {finished ? (
            <div className="mb-5">
              <CompletionBanner
                courseTitle={value.classroom.course.title}
                serial={finished.serial ?? value.classroom.certificate?.serial ?? null}
                certificateEnabled={value.classroom.course.certificateEnabled}
                onDismiss={() => setFinished(null)}
              />
            </div>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_350px] xl:grid-cols-[minmax(0,1fr)_380px]">
            <main id="main" className="min-w-0" data-testid="classroom-main">
              {children}
            </main>
            <aside className="hidden lg:block">
              <div className="sticky top-[calc(var(--header-height)+16px)]">
                <CurriculumPanel bundles={bundles} />
              </div>
            </aside>
          </div>
        </div>

        <Sheet open={sheet} onOpenChange={setSheet}>
          <SheetContent side="right" width="max-w-[400px]" className="overflow-y-auto p-4">
            <DialogTitle className="sr-only">{pick(locale, "কোর্স কন্টেন্ট", "Course content")}</DialogTitle>
            <CurriculumPanel bundles={bundles} onNavigate={() => setSheet(false)} />
          </SheetContent>
        </Sheet>
      </div>
    </ClassroomProvider>
  );
}

function SubHeader() {
  const { slug, classroom, itemId, openCurriculum } = useClassroom();
  const { locale } = useLocale();
  const current = itemId ? findItem(classroom.sections, itemId) : null;
  const kindLabel = current ? itemKindLabel(current.item, locale) : null;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3" data-testid="classroom-topbar">
      <div className="flex min-w-0 flex-1 items-center gap-2 text-[13.5px]">
        <IconButton asChild label={pick(locale, "কোর্স পেজে ফিরে যান", "Back to the course page")} variant="ghost" size="sm">
          <Link href={courseHref(slug)} data-testid="classroom-back">
            <ArrowLeft />
          </Link>
        </IconButton>
        <Link href={courseHref(slug)} className="truncate font-semibold text-foreground transition-colors hover:text-primary">
          {classroom.course.title}
        </Link>
        {current ? (
          <>
            <ChevronRight className="size-3.5 shrink-0 text-subtle-foreground" aria-hidden />
            <span className="truncate text-muted-foreground">{current.item.title}</span>
          </>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {classroom.certificate ? (
          <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
            <Link href={`/verify/${encodeURIComponent(classroom.certificate.serial)}`} data-testid="classroom-certificate">
              <Award className="mr-1.5 size-3.5 text-primary" /> {pick(locale, "সার্টিফিকেট", "Certificate")}
            </Link>
          </Button>
        ) : null}
        {kindLabel ? (
          <Badge tone="primary" className="gap-1.5">
            <PlayCircle className="size-3.5" aria-hidden />
            {kindLabel}
          </Badge>
        ) : null}
        <Button type="button" variant="outline" size="sm" className="lg:hidden" onClick={openCurriculum} data-testid="classroom-open-curriculum">
          <ListTree className="mr-1.5 size-4" />
          {pick(locale, "কন্টেন্ট", "Content")}
        </Button>
      </div>
    </div>
  );
}

/** Alt+Right / Alt+Left move through the curriculum (not while typing). */
function KeyboardNav() {
  const { slug, classroom, itemId } = useClassroom();
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const { prev, next } = neighbours(classroom, itemId);
      const to = e.key === "ArrowRight" ? next : prev;
      if (!to) return;
      e.preventDefault();
      router.push(learnHref(slug, to.id));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [classroom, itemId, router, slug]);
  return null;
}

function ClassroomBlocked({ slug, error, onRetry }: { slug: string; error: unknown; onRetry: () => void }) {
  const { locale } = useLocale();
  const access = isApiError(error) && error.code === "COURSE_ACCESS_REQUIRED";
  const lapsed = access && error.reason && error.reason !== "NOT_ENROLLED";
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <Header />
      <div className="flex flex-1 items-center justify-center px-4">
        {access ? (
          <EmptyState
            icon={<Lock />}
            title={
              lapsed
                ? pick(locale, "এই কোর্সে আপনার অ্যাক্সেসের মেয়াদ শেষ হয়েছে", "Your access to this course ended")
                : pick(locale, "এই কোর্সে আপনার অ্যাক্সেস প্রয়োজন", "You need access to this course")
            }
            description={
              lapsed
                ? pick(locale, "আপনার অগ্রগতি সংরক্ষিত আছে। চালিয়ে যেতে কোর্স পেজ থেকে অ্যাক্সেস নবায়ন করুন।", "Your progress is saved. Renew access from the course page to continue.")
                : pick(locale, "লেসনগুলো খুলতে কোর্স পেজ থেকে এনরোল করুন।", "Enroll from the course page to open the lessons.")
            }
            action={
              <Button asChild>
                <Link href={courseHref(slug)}>{pick(locale, "কোর্স পেজে যান", "Go to the course page")}</Link>
              </Button>
            }
          />
        ) : (
          <ErrorState error={error} onRetry={onRetry} />
        )}
      </div>
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col bg-background" aria-busy="true" aria-label="Loading the classroom">
      <div className="h-header border-b border-border" />
      <div className="mx-auto grid w-full max-w-[1400px] flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_350px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <Skeleton className="aspect-video w-full rounded-card" />
          <Skeleton className="mt-5 h-28 w-full rounded-card" />
        </div>
        <div className="hidden space-y-3 lg:block">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      </div>
    </div>
  );
}
