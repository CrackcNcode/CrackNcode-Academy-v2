/**
 * Mux Video adapter: signs short-lived RS256 playback JWTs server-side and verifies
 * `Mux-Signature` HMAC webhooks before updating lesson status.
 */
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { config, muxEnabled } from "../../core/config";
import { HttpError } from "../../core/errors";

const WEBHOOK_TOLERANCE_SECONDS = 300;

export interface MuxPlaybackResult {
  url: string;
  posterUrl: string | null;
  thumbnailsUrl: string | null;
  expiresAt: string;
}

export function buildMuxPlayback(videoRef: string, assetId: string | null, ttlSeconds: number, viewerId: string): MuxPlaybackResult {
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  if (/^https:\/\//i.test(videoRef)) {
    return { url: videoRef, posterUrl: null, thumbnailsUrl: null, expiresAt };
  }
  if (!muxEnabled()) {
    throw new HttpError(503, "Mux Video is not configured on this server (set MUX_SIGNING_KEY_ID and MUX_SIGNING_PRIVATE_KEY)", "VIDEO_NOT_CONFIGURED");
  }
  const playbackId = (assetId || videoRef).trim();
  const privateKey = Buffer.from(config.MUX_SIGNING_PRIVATE_KEY as string, "base64").toString("utf8").includes("BEGIN")
    ? Buffer.from(config.MUX_SIGNING_PRIVATE_KEY as string, "base64").toString("utf8")
    : (config.MUX_SIGNING_PRIVATE_KEY as string);

  const signAudience = (aud: "v" | "t" | "s") =>
    jwt.sign({ sub: playbackId, aud, viewer_id: viewerId }, privateKey, {
      algorithm: "RS256",
      keyid: config.MUX_SIGNING_KEY_ID as string,
      expiresIn: ttlSeconds,
    });

  return {
    url: `https://stream.mux.com/${encodeURIComponent(playbackId)}.m3u8?token=${encodeURIComponent(signAudience("v"))}`,
    posterUrl: `https://image.mux.com/${encodeURIComponent(playbackId)}/thumbnail.jpg?token=${encodeURIComponent(signAudience("t"))}`,
    thumbnailsUrl: `https://image.mux.com/${encodeURIComponent(playbackId)}/storyboard.vtt?token=${encodeURIComponent(signAudience("s"))}`,
    expiresAt,
  };
}

/** Verify `Mux-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, "<t>.<rawBody>")>`. */
export function verifyMuxWebhook(rawBody: Buffer, header: string | undefined, secret: string, nowSeconds = Math.floor(Date.now() / 1000)): string | null {
  if (!header) return "missing Mux-Signature";
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return i === -1 ? ["", ""] : [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  if (!Number.isFinite(t) || !parts.v1) return "malformed Mux-Signature";
  if (Math.abs(nowSeconds - t) > WEBHOOK_TOLERANCE_SECONDS) return "timestamp outside tolerance";
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(`${t}.`).update(rawBody).digest("hex"));
  const provided = Buffer.from(parts.v1);
  return expected.length === provided.length && crypto.timingSafeEqual(expected, provided) ? null : "signature mismatch";
}
