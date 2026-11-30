"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  Briefcase,
  GraduationCap,
  MapPin,
} from "lucide-react";
import { Avatar, Badge, Button, Skeleton } from "@open-lms/ui";
import { Page } from "@/components/shell/layouts";
import { api } from "@/lib/api";
import { pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import { MODE_META, formatBdt, modeLabel } from "./tuition-i18n";

export function TutorProfilePage({ id }: { id: string }) {
  const { locale } = useLocale();
  const tutorQ = useQuery({
    queryKey: qk.tuition.tutor(id),
    queryFn: () => api().tuition.tutor(id),
  });

  const tutor = tutorQ.data;

  return (
    <Page className="pb-16">
      <div className="mx-auto max-w-4xl space-y-6">
        <Button asChild variant="outline">
          <Link href="/tuition">
            <ArrowLeft className="mr-1.5 size-4" />
            {pick(locale, "টিউটর তালিকায় ফিরুন", "Back to Tutors")}
          </Link>
        </Button>

        {tutorQ.isLoading ? (
          <Skeleton className="h-72 w-full rounded-2xl" />
        ) : !tutor ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
            {pick(locale, "টিউটর প্রোফাইল পাওয়া যায়নি।", "Tutor profile not found.")}
          </div>
        ) : (
          <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6">
              <div className="flex items-center gap-4">
                <Avatar src={tutor.user.avatarUrl} name={tutor.user.displayName} size="xl" />
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="font-display text-2xl font-bold text-foreground">
                      {tutor.user.displayName}
                    </h1>
                    {tutor.isVerified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#0865EE]/10 px-2.5 py-0.5 text-xs font-semibold text-[#0865EE]">
                        <BadgeCheck className="size-3.5" />
                        {pick(locale, "যাচাইকৃত", "Verified")}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {tutor.qualification ?? tutor.user.headline ?? pick(locale, "অনুমোদিত টিউটর", "Approved Tutor")}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${MODE_META[tutor.teachingMode].badgeCls}`}
                    >
                      {modeLabel(tutor.teachingMode, locale)}
                    </span>
                    {tutor.curriculum && <Badge tone="neutral">{tutor.curriculum}</Badge>}
                  </div>
                </div>
              </div>

              <div className="text-right">
                <div className="text-xs text-muted-foreground">
                  {pick(locale, "প্রত্যাশিত ফি", "Expected Fee")}
                </div>
                <div className="mt-0.5 text-xl font-bold text-[#F20D18]">
                  {tutor.expectedFeeMin
                    ? `${formatBdt(tutor.expectedFeeMin, locale)}${tutor.expectedFeeMax ? ` – ${formatBdt(tutor.expectedFeeMax, locale)}` : ""}`
                    : tutor.expectedRate ?? pick(locale, "আলোচনা সাপেক্ষ", "Negotiable")}
                </div>
              </div>
            </div>

            {tutor.bio && (
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  {pick(locale, "পরিচিতি", "About")}
                </h2>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {tutor.bio}
                </p>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-muted/20 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <BookOpen className="size-3.5 text-[#F20D18]" />
                  {pick(locale, "বিষয়সমূহ", "Subjects")}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tutor.subjects.length > 0
                    ? tutor.subjects.map((s) => (
                        <Badge key={s} tone="primary">
                          {s}
                        </Badge>
                      ))
                    : "—"}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/20 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <GraduationCap className="size-3.5 text-[#0865EE]" />
                  {pick(locale, "শ্রেণি / স্তর", "Academic Levels")}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tutor.classes.length > 0
                    ? tutor.classes.map((c) => (
                        <Badge key={c} tone="neutral">
                          {c}
                        </Badge>
                      ))
                    : "—"}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/20 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Briefcase className="size-3.5 text-muted-foreground" />
                  {pick(locale, "শিক্ষাদানের অভিজ্ঞতা", "Teaching Experience")}
                </div>
                <p className="mt-1.5 text-sm font-medium text-foreground">
                  {tutor.experienceYears ?? "—"}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/20 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <MapPin className="size-3.5 text-muted-foreground" />
                  {pick(locale, "পছন্দের এলাকা", "Preferred Locations")}
                </div>
                <p className="mt-1.5 text-sm font-medium text-foreground">
                  {[tutor.district, tutor.division, ...tutor.locations].filter(Boolean).join(", ") || "Online"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
              <p className="text-xs text-muted-foreground">
                {pick(
                  locale,
                  "এই টিউটরকে আমন্ত্রণ জানাতে আপনার টিউশন প্রয়োজন পোস্ট করুন।",
                  "Post your tuition request so verified tutors can apply directly.",
                )}
              </p>
              <Button asChild className="bg-[#F20D18] text-white hover:bg-[#d80b15]">
                <Link href="/tuition/post">
                  {pick(locale, "টিউশন পোস্ট করুন", "Post a Tuition")}
                </Link>
              </Button>
            </div>
          </div>
        )}
      </div>
    </Page>
  );
}
