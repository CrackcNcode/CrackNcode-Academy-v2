"use client";

import Link from "next/link";
import { AlertTriangle, Lock, SearchX } from "lucide-react";
import { isApiError } from "@open-lms/api-client";
import { Button, Card, EmptyState, Spinner, cn } from "@open-lms/ui";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";

/** Inline error for a failed query, with a retry. 404s read as "not found", not as an error. */
export function ErrorState({ error, onRetry, className, compact }: { error: unknown; onRetry?: () => void; className?: string; compact?: boolean }) {
  const { locale } = useLocale();
  if (isApiError(error) && error.status === 404) return <NotFoundState className={className} compact={compact} />;
  return (
    <EmptyState
      compact={compact}
      className={className}
      icon={<AlertTriangle />}
      title={pick(locale, "তথ্যটি লোড করা যায়নি", "That did not load")}
      description={errorMessage(error, locale)}
      action={
        onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            {pick(locale, "আবার চেষ্টা করুন", "Try again")}
          </Button>
        ) : undefined
      }
    />
  );
}

export function NotFoundState({ className, compact, title, description }: { className?: string; compact?: boolean; title?: string; description?: string }) {
  const { locale } = useLocale();
  return (
    <EmptyState
      compact={compact}
      className={className}
      icon={<SearchX />}
      title={title ?? pick(locale, "এই পেজটি পাওয়া যায়নি", "This page is not available")}
      description={description ?? pick(locale, "লিঙ্কটি ভুল হতে পারে, অথবা কন্টেন্টটি সরানো বা প্রাইভেট করা হয়েছে।", "The link may be broken, or the content may have been removed or made private.")}
      action={
        <Button asChild variant="soft" size="sm">
          <Link href="/">{pick(locale, "হোম পেজে যান", "Go to the home page")}</Link>
        </Button>
      }
    />
  );
}

export function SignedOutState({ title, description }: { title?: string; description?: string }) {
  const { locale } = useLocale();
  return (
    <Card className="mx-auto max-w-md">
      <EmptyState
        icon={<Lock />}
        title={title ?? pick(locale, "দেখতে সাইন ইন করুন", "Sign in to see this")}
        description={description ?? pick(locale, "যেখান থেকে শেষ করেছিলেন সেখান থেকে শুরু করতে, অগ্রগতি সংরক্ষণ করতে এবং সার্টিফিকেট পেতে সাইন ইন করুন।", "Sign in to pick up where you left off, keep your progress and earn certificates.")}
        action={
          <div className="flex gap-2">
            <Button asChild>
              <Link href="/login">{pick(locale, "সাইন ইন", "Sign in")}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/signup">{pick(locale, "অ্যাকাউন্ট তৈরি করুন", "Create account")}</Link>
            </Button>
          </div>
        }
      />
    </Card>
  );
}

/** Sentinel + spinner at the end of an infinite list. */
export function LoadMore({
  sentinelRef,
  loading,
  hasMore,
  onClick,
  endLabel,
  className,
}: {
  sentinelRef: React.Ref<HTMLDivElement>;
  loading: boolean;
  hasMore: boolean;
  onClick?: () => void;
  endLabel?: string;
  className?: string;
}) {
  const { locale } = useLocale();
  return (
    <div ref={sentinelRef} className={cn("flex min-h-10 items-center justify-center py-3", className)}>
      {loading ? (
        <Spinner />
      ) : hasMore && onClick ? (
        <Button variant="ghost" size="sm" onClick={onClick}>
          {pick(locale, "আরও দেখুন", "Load more")}
        </Button>
      ) : !hasMore && endLabel ? (
        <p className="text-xs text-subtle-foreground">{endLabel}</p>
      ) : null}
    </div>
  );
}

export function PageTitle({ title, description, actions, className }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
