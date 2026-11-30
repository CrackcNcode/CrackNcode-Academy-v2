"use client";

import type { CourseDetail, Review } from "@open-lms/types";
import { Badge, Button, Skeleton, Spinner, cn } from "@open-lms/ui";
import { useState } from "react";
import { ReportDialog } from "@/components/classroom/qa-panel";
import { TimeAgo } from "@/components/common/time-ago";
import { StaffMark, UserAvatar } from "@/components/common/user-bits";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePagedList } from "@/lib/hooks/queries";
import { formatNumber, pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import { Stars } from "./stars";

/** Share of each star rating, 0..100, from the breakdown counts. */
export function breakdownPercents(b: CourseDetail["ratingBreakdown"]): { stars: 5 | 4 | 3 | 2 | 1; count: number; percent: number }[] {
  const total = Object.values(b).reduce((a, n) => a + n, 0);
  return ([5, 4, 3, 2, 1] as const).map((s) => ({
    stars: s,
    count: b[String(s) as keyof typeof b],
    percent: total ? Math.round((b[String(s) as keyof typeof b] * 100) / total) : 0,
  }));
}

/** Reviews: the average, interactive rating distribution bars, then the reviews with instructor replies. */
export function CourseReviews({ course }: { course: CourseDetail }) {
  const { locale } = useLocale();
  const [starFilter, setStarFilter] = useState<number | undefined>(undefined);
  const list = usePagedList<Review>({
    queryKey: [...qk.courseReviews(course.slug), starFilter ?? "all"],
    fetchPage: (cursor) => api().catalog.reviews(course.slug, { cursor, limit: 10, rating: starFilter }),
  });
  const rating = course.rating;

  if (!rating || rating.count === 0) {
    return (
      <div className="rounded-card border border-border bg-card p-6 text-[14.5px] text-muted-foreground">
        {pick(locale, "এখনও কোনো রিভিউ নেই। শিক্ষার্থীরা কোর্সের কিছুটা অগ্রগতি করলে রিভিউ দিতে পারবেন।", "No reviews yet. Learners can review the course once they have made some progress.")}
      </div>
    );
  }

  return (
    <div className="grid gap-8 md:grid-cols-[260px_minmax(0,1fr)]">
      <div className="h-fit rounded-card border border-border bg-card p-5 shadow-card">
        <div className="flex items-baseline gap-3">
          <p className="font-display text-[44px] font-bold leading-none tracking-[-0.02em] tabular-nums text-foreground">
            {formatNumber(rating.average, locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
          </p>
          <div>
            <Stars value={rating.average} size={16} />
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              {pick(locale, `${formatNumber(rating.count, "bn")}টি রেটিং`, `${rating.count.toLocaleString()} ${rating.count === 1 ? "rating" : "ratings"}`)}
            </p>
          </div>
        </div>

        <ul className="mt-5 space-y-1.5" aria-label={pick(locale, "স্টার রেটিং দিয়ে ফিল্টার করুন", "Filter by star rating")}>
          {breakdownPercents(course.ratingBreakdown).map((r) => {
            const active = starFilter === r.stars;
            return (
              <li key={r.stars}>
                <button
                  type="button"
                  onClick={() => setStarFilter((prev) => (prev === r.stars ? undefined : r.stars))}
                  aria-pressed={active}
                  aria-label={pick(locale, `${formatNumber(r.stars, "bn")} স্টার দিয়ে ফিল্টার করুন (${formatNumber(r.percent, "bn")}%)`, `Filter by ${r.stars} stars (${r.percent}%)`)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-[12.5px] transition-colors hover:bg-ground-2",
                    active ? "bg-primary-soft font-semibold text-primary-soft-foreground" : "text-muted-foreground",
                  )}
                >
                  <span className="w-11 text-left tabular-nums">
                    {pick(locale, `${formatNumber(r.stars, "bn")} স্টার`, `${r.stars} star`)}
                  </span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-ground-2" aria-hidden>
                    <span className="block h-full rounded-full bg-star" style={{ width: `${r.percent}%` }} />
                  </span>
                  <span className="w-9 text-right tabular-nums">{formatNumber(r.percent, locale)}%</span>
                </button>
              </li>
            );
          })}
        </ul>

        {starFilter !== undefined ? (
          <button
            type="button"
            onClick={() => setStarFilter(undefined)}
            className="mt-3 text-[12.5px] font-semibold text-link hover:underline"
          >
            {pick(locale, "সব রেটিং দেখুন", "Show all ratings")}
          </button>
        ) : null}
      </div>

      <div>
        {starFilter !== undefined ? (
          <div className="mb-4 flex items-center gap-2 text-[13px] text-muted-foreground">
            <span>{pick(locale, "দেখানো হচ্ছে:", "Showing")}</span>
            <Badge tone="primary">
              {pick(locale, `${formatNumber(starFilter, "bn")}-স্টার রিভিউ`, `${starFilter}-star reviews`)}
            </Badge>
          </div>
        ) : null}

        {list.isPending ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="space-y-2 rounded-card border border-border bg-card p-5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            ))}
          </div>
        ) : list.items.length === 0 ? (
          <div className="rounded-card border border-border bg-card p-6 text-[14.5px] text-muted-foreground">
            {starFilter !== undefined
              ? pick(locale, `${formatNumber(starFilter, "bn")}-স্টারের কোনো লিখিত রিভিউ এখনও নেই।`, `No written ${starFilter}-star reviews yet.`)
              : pick(locale, "শিক্ষার্থীরা কোর্সটিতে রেটিং দিয়েছেন, তবে এখনও লিখিত রিভিউ দেননি।", "Learners have rated this course but not written about it yet.")}
          </div>
        ) : (
          <ul className="space-y-4" data-testid="reviews-list">
            {list.items.map((r) => (
              <ReviewRow key={r.id} review={r} />
            ))}
          </ul>
        )}

        {list.hasNextPage ? (
          <div className="pt-6">
            <Button variant="outline" onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage} data-testid="reviews-more">
              {list.isFetchingNextPage ? <Spinner size="sm" /> : null}
              {pick(locale, "আরও রিভিউ দেখুন", "More reviews")}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ReviewRow({ review }: { review: Review }) {
  const { status } = useAuth();
  const { locale } = useLocale();
  const [reporting, setReporting] = useState(false);
  return (
    <li className="rounded-card border border-border bg-card p-5 shadow-card" data-testid="review">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <UserAvatar user={review.author} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold text-foreground">{review.author.displayName}</p>
            <p className="flex items-center gap-2 text-[12.5px] text-subtle-foreground">
              <Stars value={review.rating} size={12} />
              <span className="sr-only">{pick(locale, `৫ এর মধ্যে ${formatNumber(review.rating, "bn")} রেটিং,`, `Rated ${review.rating} out of 5,`)}</span>
              <TimeAgo value={review.createdAt} />
            </p>
          </div>
        </div>
        {status === "signed-in" && !review.mine ? (
          <button
            type="button"
            onClick={() => setReporting(true)}
            className="shrink-0 text-[12.5px] text-subtle-foreground transition-colors hover:text-foreground hover:underline"
            data-testid="review-report"
          >
            {pick(locale, "রিপোর্ট", "Report")}
          </button>
        ) : null}
      </div>

      {review.body ? <p className={cn("mt-3 whitespace-pre-line text-[14.5px] leading-relaxed text-foreground")}>{review.body}</p> : null}

      {review.reply ? (
        <div className="mt-4 rounded-lg border-l-2 border-primary bg-ground-2/60 p-3.5">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-foreground">
            {review.reply.by?.displayName ?? pick(locale, "ইন্সট্রাক্টর", "The instructor")}{" "}
            <StaffMark label={pick(locale, "ইন্সট্রাক্টর", "Instructor")} />{" "}
            <span className="font-normal text-subtle-foreground">{pick(locale, "উত্তর দিয়েছেন", "replied")}</span>
          </p>
          <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed text-muted-foreground">{review.reply.body}</p>
        </div>
      ) : null}

      <ReportDialog target={reporting ? { type: "REVIEW", id: review.id } : null} onClose={() => setReporting(false)} />
    </li>
  );
}
