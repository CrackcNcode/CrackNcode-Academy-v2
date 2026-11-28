/**
 * Bunny Stream adapter: builds signed tokenized HLS URLs without leaking BUNNY_TOKEN_KEY
 * to clients, and verifies Bunny Stream webhooks using timingSafeEqual.
 */
import crypto from "node:crypto";
import { bunnyEnabled, config } from "../../core/config";
import { HttpError } from "../../core/errors";

export interface BunnyPlaybackResult {
  url: string;
  posterUrl: string | null;
  expiresAt: string;
}

function bunnyTokenUrl(baseUrl: string, path: string, ttlSeconds: number, tokenKey: string): string {
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  // Bunny CDN Token Authentication (Basic SHA-256 Base64url over tokenKey + path + expires)
  const rawHash = crypto.createHash("sha256").update(`${tokenKey}${normalizedPath}${expires}`).digest("base64");
  const token = rawHash.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  const sep = normalizedPath.includes("?") ? "&" : "?";
  return `${baseUrl.replace(/\/+$/, "")}${normalizedPath}${sep}token=${encodeURIComponent(token)}&expires=${expires}`;
}

export function buildBunnyPlayback(videoRef: string, assetId: string | null, ttlSeconds: number): BunnyPlaybackResult {
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  if (/^https:\/\//i.test(videoRef)) {
    return { url: videoRef, posterUrl: null, expiresAt };
  }
  const host = (config.BUNNY_CDN_HOST ?? "").trim().replace(/\/+$/, "");
  const ref = (assetId || videoRef).trim();
  if (!bunnyEnabled() || !host) {
    throw new HttpError(503, "Bunny Stream is not configured on this server (set BUNNY_STREAM_LIBRARY_ID, BUNNY_TOKEN_KEY, and BUNNY_CDN_HOST)", "VIDEO_NOT_CONFIGURED");
  }
  const cdnBase = /^https?:\/\//i.test(host) ? host : `https://${host}`;
  const playlistPath = `/${encodeURIComponent(ref)}/playlist.m3u8`;
  const thumbPath = `/${encodeURIComponent(ref)}/thumbnail.jpg`;
  return {
    url: bunnyTokenUrl(cdnBase, playlistPath, ttlSeconds, config.BUNNY_TOKEN_KEY as string),
    posterUrl: bunnyTokenUrl(cdnBase, thumbPath, ttlSeconds, config.BUNNY_TOKEN_KEY as string),
    expiresAt,
  };
}

/** Verify Bunny Stream webhook signature header (`X-Bunny-Signature`: hex HMAC-SHA256 over raw body). */
export function verifyBunnyWebhook(rawBody: Buffer, signatureHeader: string | undefined, secret: string): string | null {
  if (!signatureHeader) return "missing X-Bunny-Signature";
  const providedHex = signatureHeader.trim().replace(/^sha256=/i, "");
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(rawBody).digest("hex"));
  const provided = Buffer.from(providedHex);
  return expected.length === provided.length && crypto.timingSafeEqual(expected, provided) ? null : "signature mismatch";
}
