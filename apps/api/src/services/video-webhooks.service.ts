/**
 * Signature-verified webhook handlers for future video providers (Bunny Stream & Mux).
 * Updates lecture status (`READY` / `FAILED`) and duration idempotently inside a course-locked transaction.
 */
import type { VideoStatus } from "@open-lms/types";
import { config, isRealKey } from "../core/config";
import { withTransaction } from "../core/effects";
import { badRequest, HttpError } from "../core/errors";
import { verifyBunnyWebhook } from "../integrations/video-providers/bunny.adapter";
import { verifyMuxWebhook } from "../integrations/video-providers/mux.adapter";
import { adminCourseRepo } from "../repositories/admin-course.repository";
import { curriculumRepo } from "../repositories/curriculum.repository";

const MAX_DURATION = 360_000;

async function applyProviderStatus(
  provider: "BUNNY" | "MUX",
  ref: string,
  next: VideoStatus,
  durationSeconds: number | null,
): Promise<{ received: true; updated: number }> {
  return withTransaction(async (trx) => {
    const lectures = await curriculumRepo.lecturesByProvider(provider, ref, trx);
    if (!lectures.length) return { received: true as const, updated: 0 };
    const courseIds = [...new Set(lectures.map((l) => l.course_id))].sort();
    for (const id of courseIds) await adminCourseRepo.lock(id, trx);
    const itemIds = lectures.map((l) => l.item_id);
    await trx
      .updateTable("lectures")
      .set({ video_status: next })
      .where("item_id", "in", itemIds)
      .where("video_provider", "=", provider)
      .execute();
    if (durationSeconds !== null) {
      await trx.updateTable("course_items").set({ duration_seconds: durationSeconds, updated_at: new Date() }).where("id", "in", itemIds).execute();
      for (const id of courseIds) await adminCourseRepo.recount(id, trx);
    }
    return { received: true as const, updated: itemIds.length };
  });
}

export async function handleBunnyWebhook(rawBody: Buffer, signature: string | undefined): Promise<{ received: true; updated: number }> {
  const secret = config.BUNNY_WEBHOOK_SECRET?.trim();
  if (!secret || !isRealKey(secret)) {
    throw new HttpError(503, "Bunny webhooks are not configured on this server", "BUNNY_WEBHOOK_NOT_CONFIGURED");
  }
  if (!Buffer.isBuffer(rawBody)) throw badRequest("Expected a raw body", "BAD_PAYLOAD");
  const err = verifyBunnyWebhook(rawBody, signature, secret);
  if (err) throw badRequest(`Invalid signature: ${err}`, "BAD_SIGNATURE");

  let payload: { VideoGuid?: string; Status?: number; Length?: number };
  try {
    payload = JSON.parse(rawBody.toString("utf8")) as typeof payload;
  } catch {
    throw badRequest("The body is not JSON", "BAD_PAYLOAD");
  }
  const guid = payload.VideoGuid?.trim();
  if (!guid) return { received: true, updated: 0 };
  // Bunny Status codes: 3 = Finished/Ready, 4 = Resolution finished, 5 = Failed
  const next: VideoStatus | null = payload.Status === 3 || payload.Status === 4 ? "READY" : payload.Status === 5 ? "FAILED" : null;
  if (!next) return { received: true, updated: 0 };
  const rawLen = Number(payload.Length);
  const duration = next === "READY" && Number.isFinite(rawLen) && rawLen > 0 ? Math.min(MAX_DURATION, Math.round(rawLen)) : null;
  return applyProviderStatus("BUNNY", guid, next, duration);
}

export async function handleMuxWebhook(rawBody: Buffer, signature: string | undefined): Promise<{ received: true; updated: number }> {
  const secret = config.MUX_WEBHOOK_SECRET?.trim();
  if (!secret || !isRealKey(secret)) {
    throw new HttpError(503, "Mux webhooks are not configured on this server", "MUX_WEBHOOK_NOT_CONFIGURED");
  }
  if (!Buffer.isBuffer(rawBody)) throw badRequest("Expected a raw body", "BAD_PAYLOAD");
  const err = verifyMuxWebhook(rawBody, signature, secret);
  if (err) throw badRequest(`Invalid signature: ${err}`, "BAD_SIGNATURE");

  let payload: { type?: string; data?: { id?: string; duration?: number; playback_ids?: { id?: string }[] } };
  try {
    payload = JSON.parse(rawBody.toString("utf8")) as typeof payload;
  } catch {
    throw badRequest("The body is not JSON", "BAD_PAYLOAD");
  }
  const next: VideoStatus | null = payload.type === "video.asset.ready" ? "READY" : payload.type === "video.asset.errored" ? "FAILED" : null;
  if (!next) return { received: true, updated: 0 };
  const refs = [payload.data?.id, ...(payload.data?.playback_ids ?? []).map((p) => p.id)].filter((x): x is string => typeof x === "string" && x.length > 0);
  if (!refs.length) return { received: true, updated: 0 };
  const rawDur = Number(payload.data?.duration);
  const duration = next === "READY" && Number.isFinite(rawDur) && rawDur > 0 ? Math.min(MAX_DURATION, Math.round(rawDur)) : null;

  let totalUpdated = 0;
  for (const r of refs) {
    const res = await applyProviderStatus("MUX", r, next, duration);
    totalUpdated += res.updated;
  }
  return { received: true, updated: totalUpdated };
}
