/**
 * How to play one video lecture, right now. Enforces:
 *   1. requireItemAccess (enrollment, active subscription, course staff, or free preview)
 *   2. Provider allowlist & YouTube paid-course security policy
 *   3. Ready-state guard (`video_status === "READY"`)
 *   4. Concurrent playback session limits & short-lived signed playback token (for signed-in viewers)
 *   5. Server-verified dynamic watermark policy (never trusting client identity)
 *   6. Provider-specific stream authorization (EVS, Bunny Stream, Mux, DRM, HLS, MP4, YouTube)
 */
import type { Playback } from "@open-lms/types";
import { config } from "../core/config";
import type { Actor, RequestMeta } from "../core/context";
import { conflict, forbidden, notFound } from "../core/errors";
import { youtubeId } from "../domain/safe-url";
import { mintPlayback } from "../integrations/evs";
import { buildBunnyPlayback } from "../integrations/video-providers/bunny.adapter";
import { buildDrmPlaybackConfig } from "../integrations/video-providers/drm.adapter";
import { buildMuxPlayback } from "../integrations/video-providers/mux.adapter";
import { classroomRepo } from "../repositories/classroom.repository";
import { requireItemAccess } from "./access.service";
import { buildWatermarkPolicy, startPlaybackSession } from "./playback-security.service";
import { assertDomainAllowed, getVideoSecuritySettings, logVideoAccessEvent } from "./video-security.service";

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

export async function playback(viewer: Actor | null, itemId: string, meta?: RequestMeta & { origin?: string }): Promise<Playback> {
  const granted = await requireItemAccess(viewer, itemId);
  const lecture = granted.item.kind === "LECTURE" ? await classroomRepo.lecture(itemId) : undefined;
  if (!lecture || lecture.lecture_kind !== "VIDEO" || !lecture.video_provider || !lecture.video_ref) {
    throw conflict("This item is not a video", "NOT_A_VIDEO");
  }
  if (lecture.video_status !== "READY") {
    throw conflict("This video is still processing", "VIDEO_NOT_READY");
  }

  const security = await getVideoSecuritySettings();
  assertDomainAllowed(meta?.origin, security);

  const provider = lecture.video_provider;
  if (!security.playback.allowedProviders.includes(provider)) {
    await logVideoAccessEvent({
      userId: viewer?.id ?? null,
      courseId: granted.course.id,
      itemId,
      provider,
      eventType: "PLAYBACK_DENIED",
      severity: "WARNING",
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
      details: { reason: "PROVIDER_DISABLED" },
    });
    throw forbidden(`Playback via ${provider} is currently disabled by academy security settings`, "PROVIDER_DISABLED");
  }

  if (provider === "YOUTUBE" && granted.course.access_mode === "PAID" && !security.playback.allowYoutubeOnPaidCourses && !granted.preview) {
    await logVideoAccessEvent({
      userId: viewer?.id ?? null,
      courseId: granted.course.id,
      itemId,
      provider,
      eventType: "PLAYBACK_DENIED",
      severity: "WARNING",
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent ?? null,
      details: { reason: "YOUTUBE_DISALLOWED_PAID" },
    });
    throw forbidden("YouTube playback is disabled for paid lessons under academy security policy", "PROVIDER_DISABLED");
  }

  const signedIn = viewer && !granted.preview ? viewer : null;
  const resumeAt = signedIn && granted.enrollmentId ? ((await classroomRepo.progressForItem(signedIn.id, itemId))?.position_seconds ?? 0) : 0;
  const email = signedIn ? ((await classroomRepo.viewerEmail(signedIn.id))?.email ?? null) : null;

  const sessionMeta: RequestMeta = { requestId: meta?.requestId ?? "", ip: meta?.ip ?? null, userAgent: meta?.userAgent ?? null };
  const sessionInfo = viewer
    ? await startPlaybackSession({
        viewer,
        courseId: granted.course.id,
        itemId,
        provider,
        settings: security,
        meta: sessionMeta,
      })
    : null;

  const ttlSeconds = security.playback.tokenTtlSeconds;
  const forceDrm = provider === "DRM" || Boolean((lecture.security_metadata as { requireDrm?: boolean } | null)?.requireDrm);
  const drm = buildDrmPlaybackConfig(security.drm, forceDrm);
  const tokenFields = sessionInfo
    ? { sessionId: sessionInfo.sessionId, playbackToken: sessionInfo.playbackToken, tokenExpiresAt: sessionInfo.tokenExpiresAt }
    : {};

  switch (provider) {
    case "EVS": {
      const evsSession = await mintPlayback(lecture.video_ref, viewer?.id ?? "preview-anon", new URL(config.APP_WEB_URL).origin);
      const watermarkPolicy = buildWatermarkPolicy(security.watermark, {
        userId: viewer?.id ?? null,
        email,
        evsWatermark: evsSession.watermark?.text ?? null,
      });
      return {
        provider: "EVS",
        manifestUrl: evsSession.manifestUrl,
        thumbnailsUrl: evsSession.thumbnailsUrl,
        posterUrl: evsSession.posterUrl,
        watermark: evsSession.watermark?.text ?? watermarkPolicy.text,
        expiresAt: evsSession.expiresAt,
        resumeAt,
        watermarkPolicy,
        drm,
        ...tokenFields,
      };
    }
    case "BUNNY": {
      const bunny = buildBunnyPlayback(lecture.video_ref, lecture.provider_asset_id ?? null, ttlSeconds);
      const watermarkPolicy = buildWatermarkPolicy(security.watermark, { userId: viewer?.id ?? null, email });
      return {
        provider: "BUNNY",
        url: bunny.url,
        posterUrl: bunny.posterUrl,
        watermark: watermarkPolicy.text ?? email,
        expiresAt: bunny.expiresAt,
        resumeAt,
        watermarkPolicy,
        drm,
        ...tokenFields,
      };
    }
    case "MUX": {
      const mux = buildMuxPlayback(lecture.video_ref, lecture.provider_asset_id ?? null, ttlSeconds, viewer?.id ?? "preview-anon");
      const watermarkPolicy = buildWatermarkPolicy(security.watermark, { userId: viewer?.id ?? null, email });
      return {
        provider: "MUX",
        url: mux.url,
        posterUrl: mux.posterUrl,
        thumbnailsUrl: mux.thumbnailsUrl,
        watermark: watermarkPolicy.text ?? email,
        expiresAt: mux.expiresAt,
        resumeAt,
        watermarkPolicy,
        drm,
        ...tokenFields,
      };
    }
    case "DRM":
    case "HLS":
    case "MP4": {
      const watermarkPolicy = buildWatermarkPolicy(security.watermark, { userId: viewer?.id ?? null, email });
      return {
        provider,
        url: lecture.video_ref,
        posterUrl: null,
        watermark: email ?? watermarkPolicy.text,
        resumeAt,
        expiresAt: null,
        watermarkPolicy,
        drm: provider === "DRM" ? (drm ?? buildDrmPlaybackConfig(security.drm, true)) : drm,
        ...tokenFields,
      };
    }
    case "YOUTUBE": {
      const id = YOUTUBE_ID.test(lecture.video_ref) ? lecture.video_ref : youtubeId(lecture.video_ref);
      if (!id) throw notFound("This video is not available", "VIDEO_NOT_FOUND");
      const watermarkPolicy = buildWatermarkPolicy(security.watermark, { userId: viewer?.id ?? null, email });
      return {
        provider: "YOUTUBE",
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0`,
        resumeAt,
        watermark: watermarkPolicy.enabled ? watermarkPolicy.text : null,
        expiresAt: null,
        watermarkPolicy,
        drm: null,
        ...tokenFields,
      };
    }
  }
}
