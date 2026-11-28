/**
 * DRM Encrypted Media adapter (Widevine / FairPlay). Provides client EME config pointing at
 * CrackNCode's server-gated license proxy (/api/learn/drm/license) and handles server-to-server
 * license exchange without ever exposing DRM secret keys to browsers.
 */
import type { PlaybackDrmConfig, VideoSecuritySettings } from "@open-lms/types";
import { config } from "../../core/config";
import { HttpError } from "../../core/errors";

export function buildDrmPlaybackConfig(settings: VideoSecuritySettings["drm"], forceEnable: boolean): PlaybackDrmConfig | null {
  if (!forceEnable && !settings.enabled) return null;
  const systems: ("WIDEVINE" | "FAIRPLAY")[] = [];
  if (settings.widevineEnabled) systems.push("WIDEVINE");
  if (settings.fairplayEnabled) systems.push("FAIRPLAY");
  if (!systems.length) return null;
  return {
    enabled: true,
    systems,
    licenseProxyUrl: "/api/learn/drm/license",
    fairplayCertificateUrl: settings.fairplayCertificateUrl ?? null,
  };
}

export async function proxyDrmLicense(opts: {
  keySystem: "WIDEVINE" | "FAIRPLAY";
  challengeBase64: string;
  sessionId: string;
  userId: string;
  itemId: string;
  settings: VideoSecuritySettings["drm"];
}): Promise<{ licenseBase64: string; contentKeyMode: "PROXY" | "ENV_CONFIGURED" }> {
  const upstream =
    opts.keySystem === "WIDEVINE"
      ? (opts.settings.widevineLicenseUrl || config.DRM_WIDEVINE_PROXY_URL || null)
      : (opts.settings.fairplayLicenseUrl || config.DRM_FAIRPLAY_PROXY_URL || null);

  if (!upstream) {
    throw new HttpError(503, `No ${opts.keySystem} license server URL is configured`, "DRM_NOT_CONFIGURED");
  }

  let res: Response;
  try {
    res = await fetch(upstream, {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        ...(config.DRM_LICENSE_SHARED_SECRET ? { Authorization: `Bearer ${config.DRM_LICENSE_SHARED_SECRET}` } : {}),
        "X-CrackNCode-Session": opts.sessionId,
        "X-CrackNCode-Viewer": opts.userId,
        "X-CrackNCode-Item": opts.itemId,
      },
      body: Buffer.from(opts.challengeBase64, "base64"),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new HttpError(502, "Upstream DRM license server is unreachable", "DRM_LICENSE_UNAVAILABLE");
  }

  if (!res.ok) {
    throw new HttpError(502, `DRM license server returned ${res.status}`, "DRM_LICENSE_REJECTED");
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return { licenseBase64: buf.toString("base64"), contentKeyMode: "PROXY" };
}
