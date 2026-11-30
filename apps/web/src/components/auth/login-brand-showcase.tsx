"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/common/wordmark";
import { pick, useLocale } from "@/lib/i18n";

type OrbitNode = {
  id: string;
  label: string;
  angleDeg: number;
  accent: "red" | "blue" | "cyan";
  floatDelay: string;
  icon: ReactNode;
};

function AiIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
      <circle cx="12" cy="12" r="3.5" />
    </svg>
  );
}

function CodeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m8 8-4 4 4 4" />
      <path d="m16 8 4 4-4 4" />
      <path d="m13.5 5-3 14" />
    </svg>
  );
}

function ReactIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none" />
      <ellipse cx="12" cy="12" rx="9" ry="3.8" />
      <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)" />
      <ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(120 12 12)" />
    </svg>
  );
}

function NextJsIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 15.5V8.5l7.2 9.2" />
      <path d="M15 8.5v4.5" />
    </svg>
  );
}

function JsIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <path d="M10.5 10.5v4.2a1.8 1.8 0 0 1-3.2 1.1" />
      <path d="M16.5 11.2c-.4-.5-1-.7-1.7-.7-.9 0-1.5.5-1.5 1.2 0 1.6 3.4.9 3.4 2.8 0 .9-.8 1.5-1.9 1.5-.9 0-1.6-.3-2.1-.9" />
    </svg>
  );
}

function PythonIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3.5c-3 0-3.5 1.3-3.5 2.8V8h4v1H6.8C5 9 4 10.3 4 12.2c0 2 .9 3.2 2.5 3.2H8v-2c0-1.5 1.2-2.6 2.8-2.6h3.4c1.2 0 2.3-1 2.3-2.3V6.3C16.5 4.7 15 3.5 12 3.5Z" />
      <path d="M12 20.5c3 0 3.5-1.3 3.5-2.8V16h-4v-1h5.7c1.8 0 2.8-1.3 2.8-3.2 0-2-.9-3.2-2.5-3.2H16v2c0 1.5-1.2 2.6-2.8 2.6H9.8c-1.2 0-2.3 1-2.3 2.3v2.2c0 1.6 1.5 2.8 4.5 2.8Z" />
    </svg>
  );
}

function DatabaseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <ellipse cx="12" cy="6" rx="7" ry="2.8" />
      <path d="M5 6v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6" />
      <path d="M5 12v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6" />
    </svg>
  );
}

function CloudIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 18h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.8 8.8 4.2 4.2 0 0 0 7 18Z" />
    </svg>
  );
}

function SecurityIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3 5 6v5.5c0 4.5 3 8.4 7 9.5 4-1.1 7-5 7-9.5V6l-7-3Z" />
      <path d="m9.5 12 1.8 1.8 3.4-3.6" />
    </svg>
  );
}

function GraduationIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m2 9.5 10-4.5 10 4.5-10 4.5-10-4.5Z" />
      <path d="M6 11.5v4.8c0 1.5 2.7 2.7 6 2.7s6-1.2 6-2.7v-4.8" />
      <path d="M22 9.5v5" />
    </svg>
  );
}

function InnovationIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 18h6M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.8 10.6c.7.6 1.2 1.4 1.3 2.4h5c.1-1 .6-1.8 1.3-2.4A6 6 0 0 0 12 3Z" />
    </svg>
  );
}

function AutomationIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v2.2m0 14.6v2.2M4.9 4.9l1.6 1.6m11 11 1.6 1.6M2.5 12h2.2m14.6 0h2.2M4.9 19.1l1.6-1.6m11-11 1.6-1.6" />
    </svg>
  );
}

const INNER_NODES: OrbitNode[] = [
  { id: "ai", label: "Artificial Intelligence", angleDeg: 20, accent: "red", floatDelay: "0s", icon: <AiIcon /> },
  { id: "code", label: "Programming", angleDeg: 110, accent: "cyan", floatDelay: "0.9s", icon: <CodeIcon /> },
  { id: "react", label: "React", angleDeg: 200, accent: "blue", floatDelay: "1.8s", icon: <ReactIcon /> },
  { id: "nextjs", label: "Next.js", angleDeg: 290, accent: "red", floatDelay: "2.7s", icon: <NextJsIcon /> },
];

const MIDDLE_NODES: OrbitNode[] = [
  { id: "js", label: "JavaScript", angleDeg: 55, accent: "blue", floatDelay: "0.4s", icon: <JsIcon /> },
  { id: "python", label: "Python", angleDeg: 145, accent: "cyan", floatDelay: "1.4s", icon: <PythonIcon /> },
  { id: "db", label: "Database", angleDeg: 235, accent: "red", floatDelay: "2.3s", icon: <DatabaseIcon /> },
  { id: "cloud", label: "Cloud Computing", angleDeg: 325, accent: "blue", floatDelay: "3.1s", icon: <CloudIcon /> },
];

const OUTER_NODES: OrbitNode[] = [
  { id: "sec", label: "Cybersecurity", angleDeg: 15, accent: "cyan", floatDelay: "0.7s", icon: <SecurityIcon /> },
  { id: "edu", label: "Education", angleDeg: 105, accent: "red", floatDelay: "1.6s", icon: <GraduationIcon /> },
  { id: "innov", label: "Innovation", angleDeg: 195, accent: "blue", floatDelay: "2.5s", icon: <InnovationIcon /> },
  { id: "auto", label: "Automation", angleDeg: 285, accent: "red", floatDelay: "3.4s", icon: <AutomationIcon /> },
];

const FLOATING_WORDS = [
  { word: "BUILD", style: { top: "17%", left: "16%", animationDelay: "0s" } },
  { word: "CREATE", style: { top: "24%", right: "14%", animationDelay: "3s" } },
  { word: "INNOVATE", style: { bottom: "26%", left: "12%", animationDelay: "6s" } },
  { word: "LEARN", style: { bottom: "18%", right: "17%", animationDelay: "9s" } },
  { word: "AUTOMATE", style: { top: "48%", left: "8%", animationDelay: "12s" } },
  { word: "DEVELOP", style: { top: "52%", right: "9%", animationDelay: "15s" } },
];

const ACCENT_RING: Record<OrbitNode["accent"], string> = {
  red: "text-[#F20D18] border-[#F20D18]/35 shadow-[0_8px_24px_rgba(0,0,0,0.55),0_0_18px_rgba(242,13,24,0.18)]",
  blue: "text-[#0865EE] border-[#0865EE]/35 shadow-[0_8px_24px_rgba(0,0,0,0.55),0_0_18px_rgba(8,101,238,0.2)]",
  cyan: "text-[#38BDF8] border-[#38BDF8]/35 shadow-[0_8px_24px_rgba(0,0,0,0.55),0_0_18px_rgba(56,189,248,0.18)]",
};

function OrbitRing({
  diameter,
  duration,
  direction,
  nodes,
  className = "",
}: {
  diameter: number;
  duration: string;
  direction: "cw" | "ccw";
  nodes: OrbitNode[];
  className?: string;
}) {
  const radius = diameter / 2;
  const ringAnim = direction === "cw" ? "animate-orbit-cw" : "animate-orbit-ccw";
  const counterAnim = direction === "cw" ? "animate-orbit-ccw" : "animate-orbit-cw";

  return (
    <div
      style={{ width: diameter, height: diameter, "--orbit-duration": duration } as React.CSSProperties}
      className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.08] ${className}`}
    >
      <div className={`relative size-full motion-reduce:animate-none ${ringAnim}`}>
        {nodes.map((node) => {
          const rad = (node.angleDeg * Math.PI) / 180;
          const x = radius + Math.cos(rad) * radius;
          const y = radius + Math.sin(rad) * radius;
          return (
            <div
              key={node.id}
              style={{ left: x, top: y }}
              className="absolute -translate-x-1/2 -translate-y-1/2"
            >
              <div className={`motion-reduce:animate-none ${counterAnim}`}>
                <div
                  style={{ animationDelay: node.floatDelay }}
                  title={node.label}
                  aria-label={node.label}
                  className={`animate-float-subtle motion-reduce:animate-none flex size-11 items-center justify-center rounded-xl border bg-[#111520]/90 backdrop-blur-md ${ACCENT_RING[node.accent]}`}
                >
                  {node.icon}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LoginBrandShowcase() {
  const { locale } = useLocale();
  return (
    <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden border-r border-white/10 bg-[#090D14] text-white lg:flex">
      {/* Subtle technical grid texture */}
      <div
        aria-hidden
        className="hairline-grid pointer-events-none absolute inset-0 opacity-[0.14] [mask-image:radial-gradient(circle_at_center,black_30%,transparent_80%)]"
      />

      {/* Ambient radial lighting: primary red + secondary blue depth */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 size-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F20D18]/20 blur-[95px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/3 top-1/3 size-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#0865EE]/15 blur-[110px]"
      />

      {/* Small ambient particles */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <span className="animate-float-subtle motion-reduce:animate-none absolute left-[22%] top-[28%] size-1.5 rounded-full bg-[#F20D18]/70 shadow-[0_0_8px_#F20D18]" />
        <span className="animate-float-subtle motion-reduce:animate-none absolute right-[24%] top-[22%] size-1 rounded-full bg-[#38BDF8]/70 shadow-[0_0_8px_#38BDF8]" style={{ animationDelay: "1.2s" }} />
        <span className="animate-float-subtle motion-reduce:animate-none absolute bottom-[24%] left-[28%] size-1 rounded-full bg-[#0865EE]/80 shadow-[0_0_8px_#0865EE]" style={{ animationDelay: "2.1s" }} />
        <span className="animate-float-subtle motion-reduce:animate-none absolute bottom-[30%] right-[20%] size-1.5 rounded-full bg-[#F20D18]/60 shadow-[0_0_8px_#F20D18]" style={{ animationDelay: "0.7s" }} />
      </div>

      {/* Occasional subtle floating labels */}
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden xl:block">
        {FLOATING_WORDS.map((item) => (
          <span
            key={item.word}
            style={item.style}
            className="animate-label-cycle motion-reduce:hidden absolute rounded-full border border-white/10 bg-[#111520]/80 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.18em] text-[#A1A1AA] backdrop-blur-sm"
          >
            {item.word}
          </span>
        ))}
      </div>

      {/* Top-left subtle home link */}
      <div className="relative z-20 flex items-center justify-between px-8 pt-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/20 hover:text-white"
        >
          {pick(locale, "← CrackNCode Academy-তে ফিরে যান", "← Back to CrackNCode Academy")}
        </Link>
      </div>

      {/* Central Orbital System + Official Logo */}
      <div className="relative flex flex-1 items-center justify-center">
        <div className="relative size-[520px] scale-[0.86] xl:scale-100">
          {/* Orbital Rings */}
          <OrbitRing diameter={270} duration="34s" direction="cw" nodes={INNER_NODES} />
          <OrbitRing diameter={390} duration="46s" direction="ccw" nodes={MIDDLE_NODES} />
          <OrbitRing diameter={496} duration="60s" direction="cw" nodes={OUTER_NODES} className="hidden xl:block" />

          {/* Center Brand Pedestal */}
          <div className="relative z-20 flex h-full flex-col items-center justify-center text-center">
            <BrandLogo
              variant="login"
              asLink={false}
              size="lg"
              imgClassName="w-[240px] md:w-[320px] lg:w-[380px] xl:w-[400px]"
            />

            <p className="mt-4 text-[11.5px] font-semibold uppercase tracking-[0.26em] text-[#A1A1AA]">
              Learn. Build. Innovate.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom subtle status line */}
      <div className="relative z-20 flex items-center justify-between px-8 pb-6 text-[11.5px] text-[#A1A1AA]">
        <span>{pick(locale, "ইঞ্জিনিয়ারিং ও AI লার্নিং প্ল্যাটফর্ম", "Engineering & AI Learning Platform")}</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-[#F20D18] shadow-[0_0_6px_#F20D18]" />
          CrackNCode Academy
        </span>
      </div>
    </div>
  );
}
