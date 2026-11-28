"use client";

import Link from "next/link";
import { cn } from "@open-lms/ui";

export function LogoMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/crackncode-symbol.png"
      alt="CrackNCode symbol"
      width={32}
      height={32}
      className={cn("size-8 shrink-0 object-contain", className)}
    />
  );
}

export function Wordmark({
  compact,
  className,
  textClassName,
}: {
  compact?: boolean;
  className?: string;
  textClassName?: string;
}) {
  return (
    <Link
      href="/"
      className={cn(
        "group flex min-w-0 items-center gap-2.5 rounded-lg transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      aria-label="CrackNCode Academy home"
    >
      {compact ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/brand/crackncode-symbol.png"
          alt="CrackNCode Academy"
          width={32}
          height={32}
          className="h-8 w-auto object-contain"
        />
      ) : (
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/crackncode-logo.png"
            alt="CrackNCode Academy"
            width={180}
            height={42}
            className="h-8 w-auto max-w-[170px] sm:max-w-[200px] object-contain dark:rounded-lg dark:bg-white/95 dark:px-2 dark:py-0.5"
          />
          <span
            className={cn(
              "hidden sm:inline-flex items-center rounded-md bg-primary-soft px-2 py-0.5 font-display text-[11px] font-bold uppercase tracking-wider text-primary border border-primary/20",
              textClassName,
            )}
          >
            Academy
          </span>
        </div>
      )}
    </Link>
  );
}
