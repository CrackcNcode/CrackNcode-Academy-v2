"use client";

import Link from "next/link";
import { cn } from "@open-lms/ui";
import { useAcademyMeta } from "@/lib/meta";

/**
 * Centralized official CrackNCode Academy logo assets.
 * - lightLogo: used on light surfaces across the site.
 * - darkLogo: genuine transparent PNG used on dark surfaces across the site.
 * - loginLogo: dedicated transparent dark-background PNG always used on the Login Page.
 */
export const BRAND_LOGOS = {
  lightLogo: {
    src: "/brand/crackncode-official.png",
    width: 891,
    height: 201,
    alt: "CrackNCode Academy",
  },
  darkLogo: {
    src: "/brand/crackncode-official-dark.png",
    width: 1024,
    height: 341,
    alt: "CrackNCode Academy",
  },
  loginLogo: {
    src: "/brand/crackncode-official-dark.png",
    width: 1024,
    height: 341,
    alt: "CrackNCode Academy",
  },
} as const;

export function LogoMark({ className, srcOverride }: { className?: string; srcOverride?: string | null }) {
  const meta = useAcademyMeta().data;
  const src = srcOverride ?? meta?.faviconUrl ?? "/brand/crackncode-symbol.png";
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt="CrackNCode Academy emblem"
      width={32}
      height={32}
      className={cn("size-8 shrink-0 object-contain", className)}
    />
  );
}

/**
 * Official CrackNCode Academy main logo.
 * - variant="auto" (default): switches between lightLogo and darkLogo based on active theme.
 * - variant="login": always renders loginLogo directly for the dark Login Page showcase.
 */
export function BrandLogo({
  compact,
  className,
  imgClassName,
  asLink = true,
  size = "md",
  variant = "auto",
}: {
  compact?: boolean;
  className?: string;
  imgClassName?: string;
  asLink?: boolean;
  size?: "sm" | "md" | "lg";
  variant?: "auto" | "dark" | "login";
}) {
  const sizeCls =
    size === "lg"
      ? "w-[220px] sm:w-[280px] md:w-[320px] lg:w-[380px]"
      : size === "sm"
        ? "w-[160px] sm:w-[185px]"
        : "w-[190px] sm:w-[245px] lg:w-[295px]";

  const inner = compact ? (
    <LogoMark className={size === "sm" ? "size-7" : "size-8"} />
  ) : variant === "login" || variant === "dark" ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={variant === "login" ? BRAND_LOGOS.loginLogo.src : BRAND_LOGOS.darkLogo.src}
      alt={BRAND_LOGOS.darkLogo.alt}
      width={BRAND_LOGOS.darkLogo.width}
      height={BRAND_LOGOS.darkLogo.height}
      className={cn(sizeCls, "block h-auto object-contain", imgClassName)}
    />
  ) : (
    <span className="inline-flex items-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={BRAND_LOGOS.lightLogo.src}
        alt={BRAND_LOGOS.lightLogo.alt}
        width={BRAND_LOGOS.lightLogo.width}
        height={BRAND_LOGOS.lightLogo.height}
        className={cn(sizeCls, "block h-auto object-contain dark:hidden", imgClassName)}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={BRAND_LOGOS.darkLogo.src}
        alt={BRAND_LOGOS.darkLogo.alt}
        width={BRAND_LOGOS.darkLogo.width}
        height={BRAND_LOGOS.darkLogo.height}
        className={cn(sizeCls, "hidden h-auto object-contain dark:block", imgClassName)}
      />
    </span>
  );

  if (!asLink) {
    return <span className={cn("inline-flex min-w-0 items-center", className)}>{inner}</span>;
  }

  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex min-w-0 items-center rounded-lg transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      aria-label="CrackNCode Academy home"
    >
      {inner}
    </Link>
  );
}

export function Wordmark({
  compact,
  className,
  imgClassName,
}: {
  compact?: boolean;
  className?: string;
  imgClassName?: string;
}) {
  return <BrandLogo compact={compact} className={className} imgClassName={imgClassName} />;
}
