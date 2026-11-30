import type { MetadataRoute } from "next";
import type { AcademyMeta } from "@open-lms/types";
import { serverGet } from "@/lib/server-api";
import { serverEnv } from "@/lib/runtime-env";

export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const meta = await serverGet<AcademyMeta>("/meta", 0);
  const name = meta?.academyName || serverEnv().productName;
  const customIcon = meta?.faviconUrl;

  return {
    name,
    short_name: name,
    description: meta?.tagline || "Learn. Build. Innovate.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#F20D18",
    icons: customIcon
      ? [
          { src: customIcon, sizes: "192x192", type: "image/png" },
          { src: customIcon, sizes: "512x512", type: "image/png" },
        ]
      : [
          { src: "/brand/crackncode-symbol.png", sizes: "192x192", type: "image/png" },
          { src: "/brand/crackncode-emblem.jpg", sizes: "512x512", type: "image/jpeg" },
        ],
  };
}
