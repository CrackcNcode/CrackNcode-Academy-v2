"use client";

import { useState } from "react";
import { Lock, MessageSquare, Search } from "lucide-react";
import type { CourseDetail, QaThread } from "@open-lms/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Dialog, DialogBody, DialogContent, DialogTitle, Field, Input, Skeleton, Spinner, Textarea, toast } from "@open-lms/ui";
import { TimeAgo } from "@/components/common/time-ago";
import { UserAvatar } from "@/components/common/user-bits";
import { api } from "@/lib/api";
import { accessCta } from "@/lib/course-access";
import { errorMessage } from "@/lib/errors";
import { usePagedList } from "@/lib/hooks/queries";
import { formatNumber, pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";

export function CourseQa({ course }: { course: CourseDetail }) {
  const { locale } = useLocale();
  const cta = accessCta(course, { locale });
  const [search, setSearch] = useState("");
  const [askOpen, setAskOpen] = useState(false);

  const list = usePagedList<QaThread>({
    queryKey: ["course-qa", course.id, search.trim()],
    fetchPage: (cursor) => api().community.questions(course.id, { cursor, limit: 10, q: search.trim() || undefined }),
    enabled: cta.hasAccess,
  });

  if (!cta.hasAccess) {
    return (
      <div className="flex items-start gap-3 rounded-card border border-border bg-card p-6 shadow-card">
        <Lock className="mt-0.5 size-5 shrink-0 text-subtle-foreground" aria-hidden />
        <div>
          <h3 className="text-[15px] font-semibold text-foreground">{pick(locale, "কোর্স প্রশ্নোত্তর", "Course Q&A")}</h3>
          <p className="mt-1 text-[14px] text-muted-foreground">
            {pick(
              locale,
              "শিক্ষার্থীদের প্রশ্ন দেখতে, ইন্সট্রাক্টরের উত্তর পড়তে এবং নিজের প্রশ্ন করতে কোর্সে এনরোল করুন।",
              "Enroll in this course to browse student questions, read instructor answers, and ask your own questions.",
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle-foreground" aria-hidden />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={pick(locale, "প্রশ্ন খুঁজুন...", "Search questions...")}
            className="pl-9"
            aria-label={pick(locale, "কোর্সের প্রশ্ন খুঁজুন", "Search course questions")}
          />
        </div>
        <Button size="sm" onClick={() => setAskOpen(true)}>
          <MessageSquare className="mr-1.5 size-4" aria-hidden />
          {pick(locale, "প্রশ্ন করুন", "Ask a question")}
        </Button>
      </div>

      {list.isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-card" />
          ))}
        </div>
      ) : list.items.length === 0 ? (
        <div className="rounded-card border border-border bg-card p-6 text-[14.5px] text-muted-foreground">
          {search.trim()
            ? pick(locale, "আপনার অনুসন্ধানের সাথে কোনো প্রশ্ন মেলেনি।", "No questions matched your search.")
            : pick(locale, "এখনও কোনো প্রশ্ন নেই। প্রথম প্রশ্নটি আপনিই করুন।", "No questions yet. Be the first to ask a question.")}
        </div>
      ) : (
        <ul className="space-y-3">
          {list.items.map((t) => (
            <li key={t.id} className="rounded-card border border-border bg-card p-5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <UserAvatar user={t.author} size="sm" />
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-semibold text-foreground">{t.title}</h3>
                    <p className="text-[12.5px] text-subtle-foreground">
                      {t.author.displayName} · <TimeAgo value={t.createdAt} />
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {t.answered ? <Badge tone="success">{pick(locale, "উত্তর দেওয়া হয়েছে", "Answered")}</Badge> : null}
                  <Badge tone="neutral">
                    {pick(
                      locale,
                      `${formatNumber(t.replyCount, "bn")}টি উত্তর`,
                      `${t.replyCount} ${t.replyCount === 1 ? "reply" : "replies"}`,
                    )}
                  </Badge>
                </div>
              </div>
              {t.bodyHtml ? <div className="lms-prose mt-3 line-clamp-3 text-[14px]" dangerouslySetInnerHTML={{ __html: t.bodyHtml }} /> : null}
            </li>
          ))}
        </ul>
      )}

      {list.hasNextPage ? (
        <div>
          <Button variant="outline" onClick={() => void list.fetchNextPage()} disabled={list.isFetchingNextPage}>
            {list.isFetchingNextPage ? <Spinner size="sm" /> : null}
            {pick(locale, "আরও প্রশ্ন দেখুন", "Load more questions")}
          </Button>
        </div>
      ) : null}

      <AskQuestionDialog courseId={course.id} open={askOpen} onClose={() => setAskOpen(false)} />
    </div>
  );
}

function AskQuestionDialog({ courseId, open, onClose }: { courseId: string; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const { locale } = useLocale();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const mut = useMutation({
    mutationFn: () => api().community.ask(courseId, { title: title.trim(), body: body.trim() }),
    onSuccess: () => {
      toast.success({ title: pick(locale, "প্রশ্ন পোস্ট করা হয়েছে", "Question posted") });
      setTitle("");
      setBody("");
      void qc.invalidateQueries({ queryKey: ["course-qa", courseId] });
      void qc.invalidateQueries({ queryKey: qk.courseAll });
      onClose();
    },
    onError: (e) => toast.error({ title: errorMessage(e, locale) }),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg p-6">
        <DialogTitle className="font-display text-lg font-bold">{pick(locale, "প্রশ্ন করুন", "Ask a question")}</DialogTitle>
        <DialogBody className="mt-4 space-y-4">
          <Field label={pick(locale, "প্রশ্নের শিরোনাম", "Question title")} htmlFor="qa-title">
            <Input id="qa-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={pick(locale, "আপনার প্রশ্নটি সংক্ষেপে লিখুন", "Summarize your question")} maxLength={160} />
          </Field>
          <Field label={pick(locale, "বিস্তারিত", "Details")} htmlFor="qa-body">
            <Textarea id="qa-body" value={body} onChange={(e) => setBody(e.target.value)} placeholder={pick(locale, "প্রেক্ষাপট বা আপনি কী চেষ্টা করেছেন তা লিখুন...", "Add context or what you have tried...")} rows={4} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {pick(locale, "বাতিল", "Cancel")}
            </Button>
            <Button type="button" loading={mut.isPending} disabled={title.trim().length < 3 || body.trim().length < 3} onClick={() => mut.mutate()}>
              {pick(locale, "প্রশ্ন পোস্ট করুন", "Post question")}
            </Button>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
