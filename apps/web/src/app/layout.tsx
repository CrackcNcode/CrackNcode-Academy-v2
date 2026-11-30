import type { Metadata, Viewport } from "next";
import type { AcademyMeta } from "@open-lms/types";
import { cookies, headers } from "next/headers";
import "./globals.css";
import { display, mono, sans } from "./fonts";
import { Providers } from "@/lib/providers";
import type { Locale } from "@/lib/i18n";
import { serverGet } from "@/lib/server-api";
import { serverEnv } from "@/lib/runtime-env";
import { THEME_BOOT } from "@/lib/stores/theme";

const LOCALE_BOOT = `(function(){try{var l=localStorage.getItem('cn_locale');if(l==='bn'||l==='en'){document.documentElement.lang=l;}}catch(e){}})();`;

// Per request: the product name and /env.js come from the container's environment,
// and the CSP nonce is per response.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const meta = await serverGet<AcademyMeta>("/meta", 0);
  const name = meta?.academyName || serverEnv().productName;
  const mainImage = "/brand/crackncode-official.png";
  const favicon = meta?.faviconUrl || "/brand/crackncode-symbol.png";

  return {
    title: { default: `${name} — Learn Skills. Build Your Future.`, template: `%s | ${name}` },
    description: meta?.tagline || "CrackNCode Academy: practical skills from industry-focused courses designed to help you build real projects, grow your career, and unlock new opportunities.",
    openGraph: {
      siteName: name,
      type: "website",
      title: `${name} — Learn Skills. Build Your Future.`,
      description: "Practical technology and digital skills courses designed to help you build real projects, grow your career, and unlock new opportunities.",
      images: [{ url: mainImage, alt: name }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${name} — Learn Skills. Build Your Future.`,
      description: "Practical technology and digital skills courses designed to help you build real projects, grow your career, and unlock new opportunities.",
      images: [mainImage],
    },
    icons: {
      icon: favicon,
      shortcut: favicon,
      apple: favicon,
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#090E16" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [hdrs, cookieStore] = await Promise.all([headers(), cookies()]);
  const nonce = hdrs.get("x-nonce") ?? undefined;
  const rawLocale = cookieStore.get("cn_locale")?.value;
  const initialLocale: Locale = rawLocale === "en" ? "en" : "bn";
  return (
    <html lang={initialLocale} suppressHydrationWarning className={`${sans.variable} ${display.variable} ${mono.variable}`}>
      <head>
        {/* Applies the saved theme and locale before first paint (no flash). */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: LOCALE_BOOT }} />
        {/* Runtime config (API URL, product name), parser-blocking so it runs before any
            client code reads it. Browsers hide nonce attributes from the DOM, hence the
            suppressed hydration warning. It is tiny and same-origin, so blocking is cheap. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/env.js" nonce={nonce} suppressHydrationWarning />
      </head>
      <body className="min-h-dvh font-sans">
        <Providers initialLocale={initialLocale}>{children}</Providers>
      </body>
    </html>
  );
}
