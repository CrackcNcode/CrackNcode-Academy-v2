"use client";

import { useEffect, useRef, useState } from "react";
import type { PlaybackWatermarkPolicy, WatermarkSize, WatermarkTimestampFormat } from "@open-lms/types";
import { cn } from "@open-lms/ui";

const SIZE_CLASSES: Record<WatermarkSize, string> = {
  SM: "px-2 py-1 text-[10.5px] sm:text-[11px] gap-1.5",
  MD: "px-2.5 py-1 text-[11px] sm:text-[12.5px] gap-2",
  LG: "px-3 py-1.5 text-[12px] sm:text-[14px] gap-2",
};

const ICON_SIZES: Record<WatermarkSize, string> = {
  SM: "size-3 sm:size-3.5",
  MD: "size-3.5 sm:size-4",
  LG: "size-4 sm:size-5",
};

/** Safe zones so the watermark stays clear of center focus & bottom control bar on mobile and desktop. */
const SAFE_ZONES: readonly { x: number; y: number }[] = [
  { x: 6, y: 14 },
  { x: 56, y: 14 },
  { x: 30, y: 16 },
  { x: 8, y: 42 },
  { x: 58, y: 44 },
  { x: 10, y: 66 },
  { x: 54, y: 66 },
];

function pickNextPos(prevIndex: number): { index: number; x: number; y: number } {
  const choices = SAFE_ZONES.map((z, i) => ({ ...z, i })).filter((z) => z.i !== prevIndex);
  const picked = choices[Math.floor(Math.random() * choices.length)] ?? SAFE_ZONES[0]!;
  const jitterX = (Math.random() - 0.5) * 6;
  const jitterY = (Math.random() - 0.5) * 4;
  return {
    index: SAFE_ZONES.indexOf(picked) >= 0 ? SAFE_ZONES.indexOf(picked) : 0,
    x: Math.max(4, Math.min(64, picked.x + jitterX)),
    y: Math.max(11, Math.min(72, picked.y + jitterY)),
  };
}

function formatStamp(now: Date, format: WatermarkTimestampFormat = "UTC"): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  if (format === "LOCAL") {
    return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  }
  if (format === "DATE_TIME") {
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  }
  return `${pad(now.getUTCHours())}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())} UTC`;
}

/**
 * Dynamic student watermark rendered inside the fullscreen player surface.
 * Moves across non-intrusive safe zones at randomized 15–25s intervals and reports
 * DOM removal/hiding tampering to server access logs.
 */
export function DynamicWatermark({
  policy,
  fallbackText,
  onTamperDetected,
}: {
  policy?: PlaybackWatermarkPolicy | null;
  fallbackText?: string | null;
  onTamperDetected?: () => void;
}) {
  const enabled = policy ? policy.enabled : !!fallbackText;
  const hostRef = useRef<HTMLDivElement>(null);
  const nodeRef = useRef<HTMLDivElement>(null);
  const tamperedReported = useRef(false);
  const onTamperRef = useRef(onTamperDetected);
  onTamperRef.current = onTamperDetected;

  const tsFormat = policy?.timestampFormat ?? "UTC";
  const [zone, setZone] = useState(() => pickNextPos(-1));
  const [stamp, setStamp] = useState(() => formatStamp(new Date(), tsFormat));

  const baseInterval = Math.min(30, Math.max(5, policy?.intervalSeconds ?? 18));

  // Randomized repositioning loop around the configured interval (5–30s)
  useEffect(() => {
    if (!enabled) return;
    let timer = 0;
    const schedule = () => {
      const minMs = Math.max(5_000, (baseInterval - 2) * 1000);
      const maxMs = Math.min(32_000, Math.max(minMs, (baseInterval + 2) * 1000));
      const delay = minMs + Math.random() * (maxMs - minMs);
      timer = window.setTimeout(() => {
        setZone((prev) => pickNextPos(prev.index));
        schedule();
      }, delay);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [enabled, baseInterval]);

  // Live playback clock
  useEffect(() => {
    if (!enabled || !policy?.showTimestamp) return;
    setStamp(formatStamp(new Date(), tsFormat));
    const id = window.setInterval(() => setStamp(formatStamp(new Date(), tsFormat)), 1000);
    return () => window.clearInterval(id);
  }, [enabled, policy?.showTimestamp, tsFormat]);

  // Lightweight DOM integrity detector (deterrence/telemetry, never claimed as unbreakable).
  useEffect(() => {
    if (!enabled) return;
    const check = () => {
      if (tamperedReported.current) return;
      const host = hostRef.current;
      const el = nodeRef.current;
      if (!host) return;
      if (!el || !host.contains(el)) {
        tamperedReported.current = true;
        onTamperRef.current?.();
        return;
      }
      const st = window.getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) < 0.04) {
        tamperedReported.current = true;
        onTamperRef.current?.();
      }
    };
    const obs = typeof MutationObserver !== "undefined" && hostRef.current ? new MutationObserver(check) : null;
    if (obs && hostRef.current) {
      obs.observe(hostRef.current, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "hidden"] });
    }
    const id = window.setInterval(check, 5000);
    return () => {
      obs?.disconnect();
      window.clearInterval(id);
    };
  }, [enabled]);

  if (!enabled) return null;

  const opacity = Math.min(0.85, Math.max(0.08, policy?.opacity ?? 0.35));
  const size = policy?.size ?? "MD";
  const showLogo = policy ? policy.showLogo : false;
  const studentLabel = policy?.studentIdLabel ?? null;
  const maskedEmail = policy?.maskedEmail ?? (!policy ? fallbackText : null);
  const customText = policy?.customText?.trim() || null;
  const showTimestamp = policy?.showTimestamp ?? false;
  const fallbackLine = !studentLabel && !maskedEmail && !customText ? (policy?.text ?? fallbackText ?? "CrackNCode Academy") : null;

  return (
    <div ref={hostRef} aria-hidden className="pointer-events-none absolute inset-0 z-30 overflow-hidden select-none">
      <div
        ref={nodeRef}
        data-testid="dynamic-watermark"
        className={cn(
          "pointer-events-none absolute flex items-center rounded-md bg-black/35 font-mono font-semibold tracking-tight text-white backdrop-blur-[1px] transition-[left,top] duration-700 ease-out",
          SIZE_CLASSES[size],
        )}
        style={{
          left: `${zone.x}%`,
          top: `${zone.y}%`,
          opacity,
          textShadow: "0 1px 2px rgba(0,0,0,0.85)",
        }}
      >
        {showLogo ? (
          policy?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={policy.logoUrl} alt="" className={cn("shrink-0 rounded-[2px] object-contain", ICON_SIZES[size])} />
          ) : (
            <svg viewBox="0 0 24 24" className={cn("shrink-0 text-white", ICON_SIZES[size])} fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M8 7 3 12l5 5M16 7l5 5-5 5M13.5 5l-3 14" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )
        ) : null}
        <span className="whitespace-nowrap">
          {[studentLabel, maskedEmail, customText, fallbackLine, showTimestamp ? stamp : null].filter(Boolean).join(" · ")}
        </span>
      </div>
    </div>
  );
}
