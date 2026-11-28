/**
 * Controllers for Super Admin Video Security Settings, Active Playback Sessions,
 * Video Access Logs, and Video Provider Webhooks (Bunny Stream & Mux).
 */
import type { Request, Response } from "express";
import { z } from "zod";
import { VIDEO_PROVIDERS } from "@open-lms/types";
import { id, parse } from "../core/validate";
import { actorOf, meta } from "../middleware/http";
import * as videoSecurity from "../services/video-security.service";
import * as webhooks from "../services/video-webhooks.service";

const sessionIdParam = z.object({ id: z.string().regex(/^vps_[0-9A-HJKMNP-TV-Z]{26}$/, "must be a playback session id") }).strict();

const updateSecurityBody = z
  .object({
    watermark: z
      .object({
        enabled: z.boolean(),
        logoUploadId: id().nullable(),
        opacity: z.number().min(0.08).max(0.85),
        intervalSeconds: z.number().int().min(5).max(30),
        size: z.enum(["SM", "MD", "LG"]),
        showLogo: z.boolean(),
        showStudentId: z.boolean(),
        showMaskedEmail: z.boolean(),
        showFullEmail: z.boolean(),
        showTimestamp: z.boolean(),
        timestampFormat: z.enum(["UTC", "LOCAL", "DATE_TIME"]),
        customText: z.string().trim().max(80).nullable(),
      })
      .partial()
      .strict(),
    playback: z
      .object({
        maxConcurrentSessions: z.number().int().min(1).max(10),
        sessionLimitPolicy: z.enum(["REJECT_NEW", "REVOKE_OLDEST"]),
        tokenTtlSeconds: z.number().int().min(60).max(3600),
        allowedProviders: z.array(z.enum(VIDEO_PROVIDERS)).min(1).max(10),
        allowYoutubeOnPaidCourses: z.boolean(),
        allowedDomains: z.array(z.string().trim().min(2).max(120)).max(50),
      })
      .partial()
      .strict(),
    drm: z
      .object({
        enabled: z.boolean(),
        widevineEnabled: z.boolean(),
        fairplayEnabled: z.boolean(),
        widevineLicenseUrl: z.string().url().max(500).nullable(),
        fairplayLicenseUrl: z.string().url().max(500).nullable(),
        fairplayCertificateUrl: z.string().url().max(500).nullable(),
        blockUnencryptedOnDrmLessons: z.boolean(),
      })
      .partial()
      .strict(),
  })
  .partial()
  .strict();

export async function getSecurity(req: Request, res: Response) {
  res.json(await videoSecurity.getVideoSecurityAdmin(actorOf(req)));
}

export async function updateSecurity(req: Request, res: Response) {
  const body = parse(updateSecurityBody, req.body);
  res.json(await videoSecurity.updateVideoSecurityAdmin(actorOf(req), body, meta(req)));
}

export async function listSessions(req: Request, res: Response) {
  const q = parse(
    z.object({
      userId: id().optional(),
      activeOnly: z.coerce.boolean().optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }).strict(),
    req.query,
  );
  res.json(await videoSecurity.listVideoSessionsAdmin(actorOf(req), q));
}

export async function revokeSession(req: Request, res: Response) {
  const { id: sessionId } = parse(sessionIdParam, req.params);
  const { reason } = parse(z.object({ reason: z.string().trim().max(200).optional() }).strict(), req.body ?? {});
  await videoSecurity.revokeVideoSessionAdmin(actorOf(req), sessionId, reason, meta(req));
  res.status(204).end();
}

export async function listAccessLogs(req: Request, res: Response) {
  const q = parse(
    z.object({
      userId: id().optional(),
      itemId: id().optional(),
      severity: z.enum(["INFO", "WARNING", "HIGH"]).optional(),
      eventType: z.string().trim().max(64).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }).strict(),
    req.query,
  );
  res.json(await videoSecurity.listVideoAccessLogsAdmin(actorOf(req), q));
}

export async function bunnyWebhook(req: Request, res: Response) {
  res.json(await webhooks.handleBunnyWebhook(req.body as Buffer, req.get("x-bunny-signature")));
}

export async function muxWebhook(req: Request, res: Response) {
  res.json(await webhooks.handleMuxWebhook(req.body as Buffer, req.get("mux-signature")));
}
