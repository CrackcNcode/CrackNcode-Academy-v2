"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { isRestricted, restrictionMessage } from "@/lib/restriction";
import { pick, useLocale } from "@/lib/i18n";

/** Persistent while the account is suspended: the app stays readable, composers are disabled. */
export function RestrictionBanner() {
  const { user } = useAuth();
  const { locale } = useLocale();
  if (!user || !isRestricted(user)) return null;
  const until = user.suspendedUntil;
  return (
    <div role="status" data-testid="restriction-banner" className="border-b border-warning/30 bg-warning-soft text-warning-soft-foreground">
      <div className="mx-auto flex max-w-[1200px] items-start gap-2 px-4 py-2.5 text-sm">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p className="min-w-0 flex-1">
          <span className="font-semibold">{restrictionMessage(until)}</span>{" "}
          {pick(
            locale,
            "আপনি শেখা চালিয়ে যেতে পারবেন, তবে রিভিউ, প্রশ্ন ও উত্তর বন্ধ রয়েছে।",
            "You can keep learning, but reviews, questions and answers are off.",
          )}{" "}
          <Link href="/account" className="font-semibold underline">
            {pick(locale, "অ্যাকাউন্ট", "Account")}
          </Link>
        </p>
      </div>
    </div>
  );
}
