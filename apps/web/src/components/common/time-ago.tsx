"use client";

import { Tooltip } from "@open-lms/ui";
import { fullTimestamp, relativeTime } from "@/lib/time";
import { useNow } from "@/lib/hooks/use-now";
import { intlLocale, useLocale } from "@/lib/i18n";

export function TimeAgo({ value, className }: { value: string; className?: string }) {
  const now = useNow();
  const { locale } = useLocale();
  const tag = intlLocale(locale);
  return (
    <Tooltip content={fullTimestamp(value, tag)}>
      <time dateTime={value} className={className} suppressHydrationWarning>
        {relativeTime(value, now, tag)}
      </time>
    </Tooltip>
  );
}
