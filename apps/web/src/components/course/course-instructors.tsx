"use client";

import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { Instructor } from "@open-lms/types";
import { Button } from "@open-lms/ui";
import { UserAvatar, instructorHref, userTagline } from "@/components/common/user-bits";
import { pick, useLocale } from "@/lib/i18n";

export function CourseInstructors({ instructors }: { instructors: Instructor[] }) {
  const { locale } = useLocale();
  if (!instructors.length) return null;

  return (
    <ul className="space-y-4">
      {instructors.map((i) => {
        const tagline = userTagline(i);
        return (
          <li
            key={i.id}
            className="flex flex-col gap-4 rounded-card border border-border bg-card p-5 shadow-card sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:p-6"
            data-testid="course-instructor"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:items-start">
              <UserAvatar user={i} size="lg" href={instructorHref(i.username)} className="shrink-0" />
              <div className="min-w-0 flex-1">
                <Link
                  href={instructorHref(i.username)}
                  className="font-display text-[19px] font-semibold text-foreground transition-colors hover:text-primary"
                >
                  {i.displayName}
                </Link>
                {tagline ? <p className="mt-0.5 text-[13.5px] font-medium text-muted-foreground">{tagline}</p> : null}
                {i.bio ? (
                  <p className="mt-3 whitespace-pre-line text-[14.5px] leading-relaxed text-foreground/90">
                    {i.bio}
                  </p>
                ) : null}
                {i.website ? (
                  <a
                    href={i.website}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-link hover:underline"
                  >
                    {pick(locale, "ওয়েবসাইট", "Website")}
                    <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                ) : null}
              </div>
            </div>
            <div className="shrink-0">
              <Button asChild variant="outline" size="sm">
                <Link href={instructorHref(i.username)}>
                  {pick(locale, "প্রোফাইল দেখুন", "View profile")}
                  <ArrowRight className="ml-1 size-3.5" aria-hidden />
                </Link>
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
