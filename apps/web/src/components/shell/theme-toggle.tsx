"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { IconButton } from "@open-lms/ui";
import { resolveTheme, useTheme } from "@/lib/stores/theme";

/** One-click light/dark theme switcher synchronized with the shared theme store. */
export function ThemeToggle({
  testId = "theme-toggle",
  size = "md",
  className,
}: {
  testId?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const { pref, setPref } = useTheme();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const sync = () => setDark(resolveTheme(pref, !!mq?.matches) === "dark");
    sync();
    mq?.addEventListener?.("change", sync);
    return () => mq?.removeEventListener?.("change", sync);
  }, [pref]);

  return (
    <IconButton
      label={dark ? "Switch to light mode" : "Switch to dark mode"}
      variant="ghost"
      size={size}
      className={className}
      onClick={() => setPref(dark ? "light" : "dark")}
      data-testid={testId}
    >
      {dark ? <Sun /> : <Moon />}
    </IconButton>
  );
}
