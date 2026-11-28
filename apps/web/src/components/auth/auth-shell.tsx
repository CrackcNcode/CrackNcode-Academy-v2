"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, Code2, Sparkles, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/common/wordmark";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { useProductName } from "@/lib/meta";

export function AuthShell({ children }: { children: React.ReactNode }) {
  const name = useProductName();
  const pathname = usePathname();

  if (pathname === "/login") {
    return <>{children}</>;
  }

  return (
    <div className="min-h-dvh flex flex-col lg:grid lg:grid-cols-[1.1fr_1fr] bg-background">
      {/* Left side brand marketing showcase (desktop) */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#12161f] border-r border-border p-12 text-white">
        {/* Ambient brand gradients */}
        <div className="pointer-events-none absolute -left-20 -top-20 size-80 rounded-full bg-primary/20 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute bottom-0 right-0 size-96 rounded-full bg-brand-blue/20 blur-3xl" aria-hidden />

        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/crackncode-logo.png"
              alt="CrackNCode Academy"
              className="h-10 w-auto object-contain brightness-0 invert"
            />
          </Link>
        </div>

        <div className="relative z-10 max-w-lg space-y-8 my-auto py-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold backdrop-blur-md">
            <Sparkles className="size-3.5 text-primary" />
            <span>Learn Skills. Build Your Future.</span>
          </div>

          <h2 className="font-display text-[38px] font-bold leading-[1.12] tracking-tight">
            The platform built for <span className="text-primary">practical tech excellence</span>.
          </h2>

          <p className="text-[15.5px] leading-relaxed text-zinc-300">
            Join developers, designers, and students mastering real-world software engineering, mobile development, and modern technologies.
          </p>

          <div className="space-y-4 pt-2">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="size-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Production-grade projects</p>
                <p className="text-xs text-zinc-400">Write real code that you can put directly on your GitHub and resume.</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Code2 className="size-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Rubric-based instructor grading</p>
                <p className="text-xs text-zinc-400">Receive constructive feedback on every submitted assignment.</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <ShieldCheck className="size-5 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Publicly verifiable credentials</p>
                <p className="text-xs text-zinc-400">Certificates with dedicated URLs to share with employers globally.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 border-t border-white/10 pt-6 text-xs text-zinc-400 flex items-center justify-between">
          <span>© {new Date().getFullYear()} {name} · Dhaka, Bangladesh</span>
          <span>bKash · Nagad · Cards Accepted</span>
        </div>
      </div>

      {/* Right side authentication form */}
      <div className="flex flex-1 flex-col justify-between p-6 sm:p-10 lg:p-12">
        <div className="flex items-center justify-between">
          <div className="lg:hidden">
            <Wordmark />
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Link
              href="/courses"
              className="text-xs font-semibold text-muted-foreground hover:text-primary transition-colors"
            >
              Browse courses →
            </Link>
            <ThemeToggle testId="auth-theme" size="sm" />
          </div>
        </div>

        <main id="main" className="mx-auto w-full max-w-[400px] my-auto py-8">
          {children}
        </main>

        <footer className="mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-subtle-foreground pt-4">
          <Link href="/courses" className="hover:text-foreground hover:underline">
            Catalog
          </Link>
          <Link href="/login" className="hover:text-foreground hover:underline">
            Sign in
          </Link>
          <Link href="/signup" className="hover:text-foreground hover:underline">
            Create account
          </Link>
          <Link href="/verify" className="hover:text-foreground hover:underline">
            Verify certificate
          </Link>
        </footer>
      </div>
    </div>
  );
}

export function AuthHeading({ title, description }: { title: string; description?: React.ReactNode }) {
  return (
    <div className="mb-6 space-y-1.5">
      <h1 className="font-display text-[28px] font-bold leading-[1.15] tracking-[-0.02em] text-foreground">{title}</h1>
      {description ? <p className="text-[14.5px] text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export function FormAlert({ tone = "danger", children }: { tone?: "danger" | "success" | "info"; children: React.ReactNode }) {
  const cls =
    tone === "danger"
      ? "border-danger/20 bg-danger-soft text-danger-soft-foreground"
      : tone === "success"
        ? "border-success/20 bg-success-soft text-success-soft-foreground"
        : "border-primary/20 bg-primary-soft text-primary-soft-foreground";
  return (
    <div role="alert" className={`mb-4 rounded-xl border px-3.5 py-3 text-sm ${cls}`}>
      {children}
    </div>
  );
}
