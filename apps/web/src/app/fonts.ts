import { Anek_Bangla, Hind_Siliguri, JetBrains_Mono } from "next/font/google";

// Hind Siliguri for Bangla + English UI copy, Anek Bangla for display headings, JetBrains Mono for code/meta.
export const sans = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

export const display = Anek_Bangla({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

export const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});
