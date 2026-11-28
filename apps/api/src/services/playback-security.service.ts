/**
 * Short-lived HMAC-signed playback authorization, concurrent stream limits,
 * server-derived dynamic watermark payloads, suspicious playback detection,
 * and EME/DRM license authorization.
 */
import crypto from "node:crypto";
import type { PlaybackWatermarkPolicy, VideoProvider, VideoSecuritySettings } from "@open-lms/types";
import { config } from "../core/config";
import { type Actor, type RequestMeta } from "../core/context";
import { withTransaction } from "../core/effects";
import { conflict, forbidden, unauthenticated } from "../core/errors";
import { newId } from "../core/ids";
import { db } from "../db/kysely";
import { proxyDrmLicense } from "../integrations/video-providers/drm.adapter";
import { requireItemAccess } from "./access.service";
import { getVideoSecuritySettings, logVideoAccessEvent } from "./video-security.service";

export interface PlaybackTokenClaims {
  sid: string;
  uid: string;
  iid: string;
  cid: string;
  prv: VideoProvider;
  iph: string;
  exp: number;
}

function playbackSecret(): string {
  const configured = config.PLAYBACK_TOKEN_SECRET?.trim();
  if (configured) return configured;
  return crypto.createHash("sha256").update(`playback:${config.JWT_SECRET}`).digest("hex");
}

function ipDigest(ip: string | null | undefined): string {
  return crypto.createHash("sha256").update(ip ?? "unknown").digest("hex").slice(0, 16);
}

function uaDigest(ua: string | null | undefined): string {
  return crypto.createHash("sha256").update(ua ?? "unknown").digest("hex").slice(0, 16);
}

function summarizeDevice(ua: string | null | undefined): string | null {
  if (!ua) return null;
  const s = ua.trim();
  const browser = /Edg/i.test(s) ? "Edge" : /Chrome/i.test(s) ? "Chrome" : /Firefox/i.test(s) ? "Firefox" : /Safari/i.test(s) ? "Safari" : "App";
  const os = /iPhone|iPad/i.test(s) ? "iOS" : /Android/i.test(s) ? "Android" : /Mac/i.test(s) ? "macOS" : /Windows/i.test(s) ? "Windows" : /Linux/i.test(s) ? "Linux" : "Device";
  return `${browser} on ${os}`;
}

export function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const at = email.indexOf("@");
  if (at <= 0) return null;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

export function studentWatermarkCode(userId: string): string {
  const hash = crypto.createHmac("sha256", playbackSecret()).update(userId).digest("hex").slice(0, 8).toUpperCase();
  return `CNC-${hash}`;
}

export function buildWatermarkPolicy(
  settings: VideoSecuritySettings["watermark"],
  identity: { userId: string | null; email: string | null; evsWatermark?: string | null },
): PlaybackWatermarkPolicy {
  if (!settings.enabled) {
    return {
      enabled: false,
      logoUrl: null,
      opacity: settings.opacity,
      intervalSeconds: settings.intervalSeconds,
      size: settings.size,
      showLogo: false,
      studentIdLabel: null,
      maskedEmail: null,
      showTimestamp: false,
      text: null,
    };
  }
  const studentIdLabel = settings.showStudentId
    ? (identity.userId ? studentWatermarkCode(identity.userId) : "PREVIEW")
    : null;
  const emailLabel = settings.showFullEmail
    ? (identity.email ?? null)
    : settings.showMaskedEmail
      ? maskEmail(identity.email)
      : null;
  const customText = settings.customText?.trim() || null;
  const parts = [identity.evsWatermark?.trim() || null, studentIdLabel, emailLabel, customText].filter((x): x is string => !!x);
  return {
    enabled: true,
    logoUrl: settings.showLogo ? (settings.logoUrl ?? null) : null,
    opacity: settings.opacity,
    intervalSeconds: settings.intervalSeconds,
    size: settings.size,
    showLogo: settings.showLogo,
    studentIdLabel,
    maskedEmail: emailLabel,
    showTimestamp: settings.showTimestamp,
    timestampFormat: settings.timestampFormat ?? "UTC",
    customText,
    text: parts.length ? parts.join(" · ") : "CrackNCode Academy",
  };
}

export function signPlaybackToken(claims: Omit<PlaybackTokenClaims, "exp">, ttlSeconds: number): { token: string; expiresAt: Date } {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload: PlaybackTokenClaims = { ...claims, exp };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", playbackSecret()).update(encoded).digest("base64url");
  return { token: `${encoded}.${sig}`, expiresAt: new Date(exp * 1000) };
}

export function verifyPlaybackToken(token: string): { valid: true; claims: PlaybackTokenClaims } | { valid: false; reason: "MALFORMED" | "BAD_SIGNATURE" | "EXPIRED" } {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return { valid: false, reason: "MALFORMED" };
  const [encoded, sig] = parts;
  const expected = Buffer.from(crypto.createHmac("sha256", playbackSecret()).update(encoded).digest("base64url"));
  const provided = Buffer.from(sig);
  if (expected.length !== provided.length || !crypto.timingSafeEqual(expected, provided)) {
    return { valid: false, reason: "BAD_SIGNATURE" };
  }
  try {
    const claims = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as PlaybackTokenClaims;
    if (!claims?.sid || !claims?.uid || !claims?.iid || typeof claims.exp !== "number") {
      return { valid: false, reason: "MALFORMED" };
    }
    if (claims.exp * 1000 <= Date.now()) {
      return { valid: false, reason: "EXPIRED" };
    }
    return { valid: true, claims };
  } catch {
    return { valid: false, reason: "MALFORMED" };
  }
}

export async function startPlaybackSession(opts: {
  viewer: Actor;
  courseId: string;
  itemId: string;
  provider: VideoProvider;
  settings: VideoSecuritySettings;
  meta: RequestMeta;
}): Promise<{ sessionId: string; playbackToken: string; tokenExpiresAt: string }> {
  const now = new Date();
  const limit = opts.settings.playback.maxConcurrentSessions;
  const ttl = opts.settings.playback.tokenTtlSeconds;
  const sessionId = `vps_${newId()}`;
  const tokenId = `ptk_${newId()}`;
  const { token, expiresAt } = signPlaybackToken(
    {
      sid: sessionId,
      uid: opts.viewer.id,
      iid: opts.itemId,
      cid: opts.courseId,
      prv: opts.provider,
      iph: ipDigest(opts.meta.ip),
    },
    ttl,
  );

  await withTransaction(async (trx) => {
    await trx.selectFrom("users").select("id").where("id", "=", opts.viewer.id).forUpdate().executeTakeFirst();

    const active = await trx
      .selectFrom("video_playback_sessions")
      .select(["id", "ip", "created_at", "last_seen_at"])
      .where("user_id", "=", opts.viewer.id)
      .where("revoked_at", "is", null)
      .where("expires_at", ">", now)
      .orderBy("last_seen_at", "asc")
      .execute();

    if (active.length >= limit) {
      if (opts.settings.playback.sessionLimitPolicy === "REJECT_NEW") {
        await logVideoAccessEvent({
          userId: opts.viewer.id,
          courseId: opts.courseId,
          itemId: opts.itemId,
          provider: opts.provider,
          eventType: "CONCURRENT_LIMIT_HIT",
          severity: "WARNING",
          ip: opts.meta.ip,
          userAgent: opts.meta.userAgent,
          details: { activeCount: active.length, limit },
        });
        throw conflict(
          `Maximum concurrent streams (${limit}) reached on this account. Close another player or wait a moment.`,
          "CONCURRENT_PLAYBACK_LIMIT",
          { limit, activeCount: active.length },
        );
      }

      const toRevoke = active.slice(0, active.length - limit + 1).map((r) => r.id);
      if (toRevoke.length) {
        await trx
          .updateTable("video_playback_sessions")
          .set({ revoked_at: now, revoke_reason: "Exceeded max concurrent sessions (newer stream started)" })
          .where("id", "in", toRevoke)
          .execute();
        await logVideoAccessEvent(
          {
            userId: opts.viewer.id,
            courseId: opts.courseId,
            itemId: opts.itemId,
            provider: opts.provider,
            eventType: "CONCURRENT_SESSION_EVICTED",
            severity: "WARNING",
            ip: opts.meta.ip,
            userAgent: opts.meta.userAgent,
            details: { evictedIds: toRevoke, limit },
          },
          trx,
        );
      }
    }

    const distinctIps = new Set(active.map((s) => (s.ip ? String(s.ip) : null)).filter(Boolean));
    if (opts.meta.ip) distinctIps.add(opts.meta.ip);
    const suspiciousMultiIp = distinctIps.size >= 3;

    await trx
      .insertInto("video_playback_sessions")
      .values({
        id: sessionId,
        user_id: opts.viewer.id,
        course_id: opts.courseId,
        item_id: opts.itemId,
        provider: opts.provider,
        token_id: tokenId,
        ip: opts.meta.ip,
        user_agent_hash: uaDigest(opts.meta.userAgent),
        device_label: summarizeDevice(opts.meta.userAgent),
        expires_at: expiresAt,
        last_seen_at: now,
      })
      .execute();

    await logVideoAccessEvent(
      {
        userId: opts.viewer.id,
        courseId: opts.courseId,
        itemId: opts.itemId,
        sessionId,
        provider: opts.provider,
        eventType: suspiciousMultiIp ? "SUSPICIOUS_MULTI_IP_PLAYBACK" : "PLAYBACK_GRANTED",
        severity: suspiciousMultiIp ? "HIGH" : "INFO",
        ip: opts.meta.ip,
        userAgent: opts.meta.userAgent,
        details: suspiciousMultiIp ? { distinctIps: distinctIps.size } : {},
      },
      trx,
    );
  });

  return { sessionId, playbackToken: token, tokenExpiresAt: expiresAt.toISOString() };
}

export async function heartbeatPlaybackSession(
  actor: Actor,
  itemId: string,
  input: { sessionId: string; playbackToken: string },
  meta: RequestMeta,
): Promise<{ active: true; expiresAt: string; playbackToken: string; warning: string | null }> {
  const verified = verifyPlaybackToken(input.playbackToken);
  if (!verified.valid) {
    await logVideoAccessEvent({
      userId: actor.id,
      itemId,
      sessionId: input.sessionId,
      eventType: "TOKEN_INVALID",
      severity: verified.reason === "EXPIRED" ? "INFO" : "WARNING",
      ip: meta.ip,
      userAgent: meta.userAgent,
      details: { reason: verified.reason },
    });
    throw unauthenticated("Playback authorization expired; refreshing stream", "PLAYBACK_TOKEN_EXPIRED");
  }
  const { claims } = verified;
  if (claims.sid !== input.sessionId || claims.uid !== actor.id || claims.iid !== itemId) {
    await logVideoAccessEvent({
      userId: actor.id,
      itemId,
      sessionId: input.sessionId,
      eventType: "TOKEN_MISMATCH",
      severity: "HIGH",
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    throw forbidden("Playback token does not match this session", "PLAYBACK_TOKEN_MISMATCH");
  }

  const row = await db.selectFrom("video_playback_sessions").selectAll().where("id", "=", input.sessionId).executeTakeFirst();
  if (!row || row.user_id !== actor.id || row.item_id !== itemId) {
    throw forbidden("Playback session not found", "PLAYBACK_SESSION_INVALID");
  }
  if (row.revoked_at) {
    throw forbidden(row.revoke_reason || "Playback stopped because this session was revoked", "PLAYBACK_SESSION_REVOKED");
  }
  if (row.expires_at <= new Date()) {
    throw unauthenticated("Playback session expired", "PLAYBACK_TOKEN_EXPIRED");
  }

  let warning: string | null = null;
  if (meta.ip && row.ip && String(row.ip) !== meta.ip) {
    warning = "Network address changed during playback";
    await logVideoAccessEvent({
      userId: actor.id,
      courseId: row.course_id,
      itemId,
      sessionId: row.id,
      provider: row.provider,
      eventType: "SUSPICIOUS_IP_DRIFT",
      severity: "WARNING",
      ip: meta.ip,
      userAgent: meta.userAgent,
      details: { initialIp: String(row.ip), nextIp: meta.ip },
    });
  }

  const settings = await getVideoSecuritySettings();
  const next = signPlaybackToken(
    {
      sid: row.id,
      uid: row.user_id,
      iid: row.item_id,
      cid: row.course_id,
      prv: row.provider,
      iph: ipDigest(meta.ip),
    },
    settings.playback.tokenTtlSeconds,
  );

  await db
    .updateTable("video_playback_sessions")
    .set({ last_seen_at: new Date(), expires_at: next.expiresAt })
    .where("id", "=", row.id)
    .execute();

  return { active: true, expiresAt: next.expiresAt.toISOString(), playbackToken: next.token, warning };
}

export async function recordClientPlaybackEvent(
  actor: Actor | null,
  itemId: string,
  input: { sessionId?: string | null; eventType: string; severity?: "INFO" | "WARNING" | "HIGH"; details?: Record<string, unknown> },
  meta: RequestMeta,
): Promise<{ recorded: true }> {
  const granted = await requireItemAccess(actor, itemId);
  await logVideoAccessEvent({
    userId: actor?.id ?? null,
    courseId: granted.course.id,
    itemId,
    sessionId: input.sessionId ?? null,
    eventType: input.eventType.slice(0, 64),
    severity: input.severity ?? "WARNING",
    ip: meta.ip,
    userAgent: meta.userAgent,
    details: input.details ?? {},
  });
  return { recorded: true };
}

export async function endPlaybackSession(actor: Actor, itemId: string, sessionId: string): Promise<void> {
  await db
    .updateTable("video_playback_sessions")
    .set({ revoked_at: new Date(), revoke_reason: "Playback ended" })
    .where("id", "=", sessionId)
    .where("user_id", "=", actor.id)
    .where("item_id", "=", itemId)
    .where("revoked_at", "is", null)
    .execute();
}

export async function authorizeDrmLicense(
  actor: Actor,
  input: { itemId: string; sessionId: string; playbackToken: string; keySystem: "WIDEVINE" | "FAIRPLAY"; challengeBase64: string },
  meta: RequestMeta,
): Promise<{ licenseBase64: string; contentKeyMode: "PROXY" | "ENV_CONFIGURED" }> {
  const verified = verifyPlaybackToken(input.playbackToken);
  if (!verified.valid || verified.claims.sid !== input.sessionId || verified.claims.uid !== actor.id || verified.claims.iid !== input.itemId) {
    await logVideoAccessEvent({
      userId: actor.id,
      itemId: input.itemId,
      sessionId: input.sessionId,
      eventType: "DRM_LICENSE_DENIED",
      severity: "HIGH",
      ip: meta.ip,
      userAgent: meta.userAgent,
      details: { reason: verified.valid ? "MISMATCH" : verified.reason, keySystem: input.keySystem },
    });
    throw forbidden("Invalid DRM playback session", "DRM_LICENSE_DENIED");
  }

  const session = await db.selectFrom("video_playback_sessions").selectAll().where("id", "=", input.sessionId).executeTakeFirst();
  if (!session || session.revoked_at || session.expires_at <= new Date()) {
    throw forbidden("DRM session expired or revoked", "DRM_LICENSE_DENIED");
  }

  const granted = await requireItemAccess(actor, input.itemId);
  const settings = await getVideoSecuritySettings();
  const out = await proxyDrmLicense({
    keySystem: input.keySystem,
    challengeBase64: input.challengeBase64,
    sessionId: session.id,
    userId: actor.id,
    itemId: input.itemId,
    settings: settings.drm,
  });

  await logVideoAccessEvent({
    userId: actor.id,
    courseId: granted.course.id,
    itemId: input.itemId,
    sessionId: session.id,
    provider: session.provider,
    eventType: "DRM_LICENSE_ISSUED",
    severity: "INFO",
    ip: meta.ip,
    userAgent: meta.userAgent,
    details: { keySystem: input.keySystem },
  });

  return out;
}
