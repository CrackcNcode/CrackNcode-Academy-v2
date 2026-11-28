import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { display, mono, sans } from "./fonts";
import { Providers } from "@/lib/providers";
import { serverEnv } from "@/lib/runtime-env";
import { THEME_BOOT } from "@/lib/stores/theme";

// Per request: the product name and /env.js come from the container's environment,
// and the CSP nonce is per response.
export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const name = serverEnv().productName;
  return {
    title: { default: `${name} — Learn Skills. Build Your Future.`, template: `%s | ${name}` },
    description: "CrackNCode Academy: practical skills from industry-focused courses designed to help you build real projects, grow your career, and unlock new opportunities.",
    openGraph: {
      siteName: name,
      type: "website",
      title: `${name} — Learn Skills. Build Your Future.`,
      description: "Practical technology and digital skills courses designed to help you build real projects, grow your career, and unlock new opportunities.",
      images: [{ url: "/brand/crackncode-logo.png", width: 788, height: 187, alt: name }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${name} — Learn Skills. Build Your Future.`,
      description: "Practical technology and digital skills courses designed to help you build real projects, grow your career, and unlock new opportunities.",
      images: ["/brand/crackncode-logo.png"],
    },
    icons: { icon: "/icon.svg", apple: "/brand/crackncode-symbol.png" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#121417" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${display.variable} ${mono.variable}`}>
      <head>
        {/* Applies the saved theme before first paint (no flash). */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        {/* Runtime config (API URL, product name), parser-blocking so it runs before any
            client code reads it. Browsers hide nonce attributes from the DOM, hence the
            suppressed hydration warning. It is tiny and same-origin, so blocking is cheap. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/env.js" nonce={nonce} suppressHydrationWarning />
      </head>
      <body className="min-h-dvh font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
