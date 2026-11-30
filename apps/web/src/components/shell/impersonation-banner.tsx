"use client";

import { useState } from "react";
import { Eye, LogOut, ShieldAlert } from "lucide-react";
import { Button, toast } from "@open-lms/ui";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";

export function ImpersonationBanner() {
  const { impersonation, exitImpersonation } = useAuth();
  const [busy, setBusy] = useState(false);
  const { locale } = useLocale();

  if (!impersonation?.active) return null;

  const onExit = async () => {
    setBusy(true);
    try {
      await exitImpersonation();
      toast.success({ title: pick(locale, "আপনার অ্যাডমিন সেশনে ফিরে এসেছেন", "Returned to your Admin session") });
    } catch (e) {
      toast.error({ title: errorMessage(e, locale) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="status"
      data-testid="impersonation-banner"
      className="sticky top-0 z-[90] border-b border-danger/30 bg-danger px-3 py-2 text-danger-foreground shadow-md sm:px-6"
    >
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5 text-[13px] sm:text-[13.5px]">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-background/20">
            <Eye className="size-4" />
          </span>
          <div className="min-w-0">
            <span className="font-semibold">
              {pick(
                locale,
                `${impersonation.targetUser.displayName} হিসেবে দেখছেন`,
                `Viewing as ${impersonation.targetUser.displayName}`,
              )}
            </span>{" "}
            <span className="hidden opacity-90 sm:inline">
              (@{impersonation.targetUser.username} · {impersonation.targetUser.email})
            </span>
            <span className="ml-2 inline-flex items-center gap-1 rounded bg-background/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider">
              <ShieldAlert className="size-3" />
              {impersonation.mode === "READ_ONLY"
                ? pick(locale, "শুধুমাত্র দেখার মোড", "Read-Only")
                : pick(locale, "ইন্টারেক্টিভ টেস্ট মোড", "Interactive Test Mode")}
            </span>
          </div>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void onExit()}
          loading={busy}
          data-testid="exit-impersonation-btn"
          className="shrink-0 border-danger-foreground/30 bg-background text-foreground hover:bg-muted"
        >
          <LogOut className="mr-1.5 size-3.5" />
          {pick(locale, "ব্যবহারকারী মোড থেকে বের হন", "Exit View as User")}
        </Button>
      </div>
    </div>
  );
}
