/**
 * Global Video Security Settings, Active Video Playback Sessions, and Video Access Logs.
 * Restricted strictly to Super Admin / roles holding `video.security.manage`.
 */
import type {
  VideoAccessLogDto, VideoAccessSeverity, VideoPlaybackSessionDto, VideoProvider, VideoSecuritySettings,
} from "@open-lms/types";
import { VIDEO_PROVIDERS } from "@open-lms/types";
import { bunnyEnabled, drmConfigured, evsEnabled, muxEnabled } from "../core/config";
import { requirePermission, type Actor, type RequestMeta } from "../core/context";
import { badRequest, forbidden, notFound } from "../core/errors";
import { newId } from "../core/ids";
import { db, type Executor } from "../db/kysely";
import { loadMedia } from "../presenters/media.presenter";
import { loadSummaries } from "../presenters/user.presenter";
import { audit } from "./audit.service";

export const DEFAULT_VIDEO_SECURITY: VideoSecuritySettings = {
  watermark: {
    enabled: true,
    logoUploadId: null,
    logoUrl: null,
    opacity: 0.35,
    intervalSeconds: 18,
    size: "MD",
    showLogo: true,
    showStudentId: true,
    showMaskedEmail: true,
    showFullEmail: false,
    showTimestamp: true,
    timestampFormat: "UTC",
    customText: null,
  },
  playback: {
    maxConcurrentSessions: 2,
    sessionLimitPolicy: "REJECT_NEW",
    tokenTtlSeconds: 300,
    allowedProviders: [...VIDEO_PROVIDERS],
    allowYoutubeOnPaidCourses: true,
    allowedDomains: [],
  },
  drm: {
    enabled: false,
    widevineEnabled: true,
    fairplayEnabled: false,
    widevineLicenseUrl: null,
    fairplayLicenseUrl: null,
    fairplayCertificateUrl: null,
    blockUnencryptedOnDrmLessons: false,
  },
};

const TTL_MS = 5_000;
let cache: { at: number; value: VideoSecuritySettings } | null = null;

export function clearVideoSecurityCache(): void {
  cache = null;
}

export function mergeVideoSecurity(base: VideoSecuritySettings, stored: Partial<VideoSecuritySettings>): VideoSecuritySettings {
  return {
    watermark: { ...base.watermark, ...(stored.watermark ?? {}) },
    playback: {
      ...base.playback,
      ...(stored.playback ?? {}),
      allowedProviders: Array.isArray(stored.playback?.allowedProviders)
        ? stored.playback.allowedProviders
        : base.playback.allowedProviders,
      allowedDomains: Array.isArray(stored.playback?.allowedDomains)
        ? stored.playback.allowedDomains
        : base.playback.allowedDomains,
    },
    drm: { ...base.drm, ...(stored.drm ?? {}) },
  };
}

export async function getVideoSecuritySettings(exec: Executor = db): Promise<VideoSecuritySettings> {
  if (exec === db && cache && Date.now() - cache.at < TTL_MS) return cache.value;
  const row = await exec.selectFrom("settings").select("value").where("key", "=", "video_security").executeTakeFirst();
  const merged = mergeVideoSecurity(DEFAULT_VIDEO_SECURITY, (row?.value as Partial<VideoSecuritySettings>) ?? {});
  const media = merged.watermark.logoUploadId ? await loadMedia([merged.watermark.logoUploadId], exec) : null;
  const logoMedia = merged.watermark.logoUploadId ? media?.get(merged.watermark.logoUploadId) : null;
  const withInfo: VideoSecuritySettings = {
    ...merged,
    watermark: { ...merged.watermark, logoUrl: logoMedia?.url ?? null },
    providersConfigured: {
      evs: evsEnabled(),
      bunny: bunnyEnabled(),
      mux: muxEnabled(),
      drm: drmConfigured(),
    },
  };
  if (exec === db) cache = { at: Date.now(), value: withInfo };
  return withInfo;
}

export async function getVideoSecurityAdmin(actor: Actor): Promise<VideoSecuritySettings> {
  requirePermission(actor, "video.security.manage");
  return getVideoSecuritySettings();
}

export async function updateVideoSecurityAdmin(
  actor: Actor,
  patch: {
    watermark?: Partial<VideoSecuritySettings["watermark"]>;
    playback?: Partial<VideoSecuritySettings["playback"]>;
    drm?: Partial<VideoSecuritySettings["drm"]>;
  },
  meta: RequestMeta,
): Promise<VideoSecuritySettings> {
  requirePermission(actor, "video.security.manage");
  const current = await getVideoSecuritySettings();
  const next = mergeVideoSecurity(current, {
    watermark: patch.watermark ? { ...current.watermark, ...patch.watermark } : undefined,
    playback: patch.playback ? { ...current.playback, ...patch.playback } : undefined,
    drm: patch.drm ? { ...current.drm, ...patch.drm } : undefined,
  });

  if (next.watermark.opacity < 0.08 || next.watermark.opacity > 0.85) {
    throw badRequest("Watermark opacity must be between 0.08 and 0.85", "VALIDATION_FAILED");
  }
  if (next.watermark.intervalSeconds < 5 || next.watermark.intervalSeconds > 30) {
    throw badRequest("Watermark position interval must be between 5 and 30 seconds", "VALIDATION_FAILED");
  }
  if (next.playback.maxConcurrentSessions < 1 || next.playback.maxConcurrentSessions > 10) {
    throw badRequest("Max concurrent sessions must be between 1 and 10", "VALIDATION_FAILED");
  }
  if (next.playback.tokenTtlSeconds < 60 || next.playback.tokenTtlSeconds > 3600) {
    throw badRequest("Playback token expiration must be between 60 and 3600 seconds", "VALIDATION_FAILED");
  }
  if (next.playback.allowedProviders.length === 0) {
    throw badRequest("At least one playback provider must remain allowed", "VALIDATION_FAILED");
  }

  const persisted: VideoSecuritySettings = {
    watermark: {
      enabled: next.watermark.enabled,
      logoUploadId: next.watermark.logoUploadId,
      opacity: next.watermark.opacity,
      intervalSeconds: next.watermark.intervalSeconds,
      size: next.watermark.size,
      showLogo: next.watermark.showLogo,
      showStudentId: next.watermark.showStudentId,
      showMaskedEmail: next.watermark.showMaskedEmail,
      showFullEmail: !!next.watermark.showFullEmail,
      showTimestamp: next.watermark.showTimestamp,
      timestampFormat: next.watermark.timestampFormat ?? "UTC",
      customText: next.watermark.customText ?? null,
    },
    playback: {
      maxConcurrentSessions: next.playback.maxConcurrentSessions,
      sessionLimitPolicy: next.playback.sessionLimitPolicy,
      tokenTtlSeconds: next.playback.tokenTtlSeconds,
      allowedProviders: [...new Set(next.playback.allowedProviders)],
      allowYoutubeOnPaidCourses: next.playback.allowYoutubeOnPaidCourses,
      allowedDomains: [...new Set(next.playback.allowedDomains.map((d) => d.trim().toLowerCase()).filter(Boolean))],
    },
    drm: next.drm,
  };

  await db
    .insertInto("settings")
    .values({ key: "video_security", value: JSON.stringify(persisted), updated_by: actor.id })
    .onConflict((oc) => oc.column("key").doUpdateSet({ value: JSON.stringify(persisted), updated_by: actor.id, updated_at: new Date() }))
    .execute();

  clearVideoSecurityCache();

  await audit({
    actorId: actor.id,
    action: "video_security.update",
    module: "video_security",
    entityType: "settings",
    entityId: "video_security",
    ip: meta.ip,
    previousValue: { watermark: current.watermark, playback: current.playback, drm: current.drm },
    newValue: persisted,
  });

  return getVideoSecuritySettings();
}

export async function logVideoAccessEvent(
  input: {
    userId?: string | null;
    courseId?: string | null;
    itemId?: string | null;
    sessionId?: string | null;
    provider?: string | null;
    eventType: string;
    severity?: VideoAccessSeverity;
    ip?: string | null;
    userAgent?: string | null;
    details?: Record<string, unknown>;
  },
  exec: Executor = db,
): Promise<void> {
  await exec
    .insertInto("video_access_logs")
    .values({
      id: newId(),
      user_id: input.userId ?? null,
      course_id: input.courseId ?? null,
      item_id: input.itemId ?? null,
      session_id: input.sessionId ?? null,
      provider: input.provider ?? null,
      event_type: input.eventType,
      severity: input.severity ?? "INFO",
      ip: input.ip ?? null,
      user_agent: input.userAgent?.slice(0, 300) ?? null,
      details: JSON.stringify(input.details ?? {}),
    })
    .execute();
}

export async function listVideoSessionsAdmin(
  actor: Actor,
  q: { userId?: string; activeOnly?: boolean; limit?: number },
): Promise<VideoPlaybackSessionDto[]> {
  requirePermission(actor, "video.security.manage");
  let query = db
    .selectFrom("video_playback_sessions as s")
    .innerJoin("courses as c", "c.id", "s.course_id")
    .innerJoin("course_items as ci", "ci.id", "s.item_id")
    .select([
      "s.id", "s.user_id", "s.course_id", "c.title as course_title", "s.item_id", "ci.title as item_title",
      "s.provider", "s.ip", "s.device_label", "s.expires_at", "s.last_seen_at", "s.revoked_at", "s.revoke_reason", "s.created_at",
    ])
    .orderBy("s.created_at", "desc")
    .limit(Math.min(100, q.limit ?? 50));

  if (q.userId) query = query.where("s.user_id", "=", q.userId);
  if (q.activeOnly) {
    query = query.where("s.revoked_at", "is", null).where("s.expires_at", ">", new Date());
  }
  const rows = await query.execute();
  const users = await loadSummaries(rows.map((r) => r.user_id));
  return rows.map((r) => ({
    id: r.id,
    user: users.get(r.user_id) ?? null,
    courseId: r.course_id,
    courseTitle: r.course_title,
    itemId: r.item_id,
    itemTitle: r.item_title,
    provider: r.provider as VideoProvider,
    ip: r.ip ? String(r.ip) : null,
    deviceLabel: r.device_label,
    expiresAt: r.expires_at.toISOString(),
    lastSeenAt: r.last_seen_at.toISOString(),
    revokedAt: r.revoked_at?.toISOString() ?? null,
    revokeReason: r.revoke_reason,
    createdAt: r.created_at.toISOString(),
  }));
}

export async function revokeVideoSessionAdmin(actor: Actor, sessionId: string, reason: string | undefined, meta: RequestMeta): Promise<void> {
  const row = await db.selectFrom("video_playback_sessions").selectAll().where("id", "=", sessionId).executeTakeFirst();
  if (!row) throw notFound("Playback session not found", "SESSION_NOT_FOUND");
  if (row.user_id !== actor.id) {
    requirePermission(actor, "video.security.manage");
  }
  if (!row.revoked_at) {
    await db
      .updateTable("video_playback_sessions")
      .set({ revoked_at: new Date(), revoke_reason: reason?.trim() || "Revoked by administrator" })
      .where("id", "=", sessionId)
      .execute();
    await logVideoAccessEvent({
      userId: row.user_id,
      courseId: row.course_id,
      itemId: row.item_id,
      sessionId,
      provider: row.provider,
      eventType: "SESSION_REVOKED",
      severity: "WARNING",
      ip: meta.ip,
      details: { revokedBy: actor.id, reason: reason?.trim() || "Revoked by administrator" },
    });
    if (row.user_id !== actor.id) {
      await audit({
        actorId: actor.id,
        action: "video_session.revoke",
        module: "video_security",
        entityType: "video_playback_session",
        entityId: sessionId,
        ip: meta.ip,
        data: { userId: row.user_id, reason: reason ?? null },
      });
    }
  }
}

export async function listVideoAccessLogsAdmin(
  actor: Actor,
  q: { userId?: string; itemId?: string; severity?: VideoAccessSeverity; eventType?: string; limit?: number },
): Promise<VideoAccessLogDto[]> {
  requirePermission(actor, "video.security.manage");
  let query = db
    .selectFrom("video_access_logs")
    .selectAll()
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .limit(Math.min(100, q.limit ?? 50));

  if (q.userId) query = query.where("user_id", "=", q.userId);
  if (q.itemId) query = query.where("item_id", "=", q.itemId);
  if (q.severity) query = query.where("severity", "=", q.severity);
  if (q.eventType) query = query.where("event_type", "=", q.eventType);

  const rows = await query.execute();
  const users = await loadSummaries(rows.map((r) => r.user_id));
  return rows.map((r) => ({
    id: r.id,
    user: r.user_id ? (users.get(r.user_id) ?? null) : null,
    courseId: r.course_id,
    itemId: r.item_id,
    sessionId: r.session_id,
    provider: r.provider,
    eventType: r.event_type,
    severity: r.severity as VideoAccessSeverity,
    ip: r.ip ? String(r.ip) : null,
    userAgent: r.user_agent,
    details: (typeof r.details === "object" && r.details ? r.details : {}) as Record<string, unknown>,
    createdAt: r.created_at.toISOString(),
  }));
}

export function assertDomainAllowed(originHeader: string | undefined, settings: VideoSecuritySettings): void {
  const allowed = settings.playback.allowedDomains;
  if (!allowed.length || !originHeader) return;
  try {
    const hostname = new URL(originHeader).hostname.toLowerCase();
    const ok = allowed.some((d) => hostname === d || hostname.endsWith(`.${d}`));
    if (!ok) throw forbidden("Playback origin is not permitted by video security policy", "ORIGIN_NOT_ALLOWED");
  } catch (err) {
    if (err instanceof Error && err.name === "HttpError") throw err;
    throw forbidden("Invalid playback origin", "ORIGIN_NOT_ALLOWED");
  }
}
