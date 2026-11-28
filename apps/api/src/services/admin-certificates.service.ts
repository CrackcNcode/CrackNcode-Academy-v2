/**
 * Certificates in the console (area "certificates": ADMIN and SUPPORT): find, manual issue,
 * edit, reissue, revoke with a reason, restore.
 */
import { randomBytes } from "node:crypto";
import type { AdminCertificateRow, CertificateSizePreset, CertificateTemplateDesign, Page } from "@open-lms/types";
import { requireArea, type Actor, type RequestMeta } from "../core/context";
import { withTransaction } from "../core/effects";
import { conflict, notFound } from "../core/errors";
import { newId } from "../core/ids";
import { certificateSerial } from "../domain/orders";
import { db, type Executor } from "../db/kysely";
import { loadSummaries } from "../presenters/user.presenter";
import { atKey, decodeTime, olderThan, timePage } from "../repositories/keyset";
import { userNameLike } from "../repositories/text-search";
import { audit } from "./audit.service";
import { renderCertificate } from "./certificate.service";
import { resolveTemplateForCourse } from "./certificate-templates.service";

const COLUMNS = [
  "c.id",
  "c.serial",
  "c.user_id",
  "c.course_id",
  "c.learner_name",
  "c.course_title",
  "c.instructor_names",
  "c.issued_at",
  "c.revoked_at",
  "c.revoked_reason",
  "c.template_id",
  "c.template_snapshot",
  "u.email",
] as const;

function base(exec: Executor) {
  return exec.selectFrom("certificates as c").innerJoin("users as u", "u.id", "c.user_id").select([...COLUMNS, atKey("c.issued_at")]);
}

type Row = Awaited<ReturnType<ReturnType<typeof base>["execute"]>>[number];

async function present(rows: readonly Row[], exec: Executor = db): Promise<AdminCertificateRow[]> {
  const people = await loadSummaries(rows.map((r) => r.user_id), exec);
  return rows.flatMap((r) => {
    const s = people.get(r.user_id);
    if (!s) return [];
    const snap = r.template_snapshot as { design?: CertificateTemplateDesign; sizePreset?: CertificateSizePreset; widthPt?: number; heightPt?: number } | null | undefined;
    return [
      {
        id: r.id,
        serial: r.serial,
        courseId: r.course_id,
        learner: { ...s, email: String(r.email) },
        learnerName: r.learner_name,
        courseTitle: r.course_title,
        instructorNames: r.instructor_names ?? [],
        issuedAt: r.issued_at.toISOString(),
        revokedAt: r.revoked_at?.toISOString() ?? null,
        revokedReason: r.revoked_reason,
        templateId: r.template_id ?? null,
        templateSnapshot: snap?.design ?? null,
        sizePreset: snap?.sizePreset,
        widthPt: snap?.widthPt,
        heightPt: snap?.heightPt,
      },
    ];
  });
}

/** `q` matches a serial exactly (any case) or the learner's name, username or email. */
export async function listCertificates(actor: Actor, q: { q?: string; cursor?: string; limit: number }): Promise<Page<AdminCertificateRow>> {
  requireArea(actor, "certificates");
  let query = base(db);
  const text = q.q?.trim();
  if (text) query = query.where((eb) => eb.or([eb("c.serial", "=", text.toUpperCase()), userNameLike("u", text)]));
  const rows = await query.where(olderThan("c.issued_at", "c.id", decodeTime(q.cursor))).orderBy("c.issued_at", "desc").orderBy("c.id", "desc").limit(q.limit + 1).execute();
  const page = timePage(rows, q.limit);
  return { items: await present(page.items), nextCursor: page.nextCursor };
}

async function one(id: string, exec: Executor = db): Promise<AdminCertificateRow> {
  const row = await base(exec).where("c.id", "=", id).executeTakeFirst();
  if (!row) throw notFound("Certificate not found", "CERTIFICATE_NOT_FOUND");
  return (await present([row], exec))[0]!;
}

export async function issueManualCertificate(
  actor: Actor,
  input: {
    userId: string;
    courseId: string;
    learnerName?: string;
    courseTitle?: string;
    instructorNames?: string[];
    templateId?: string | null;
  },
  meta: RequestMeta,
): Promise<AdminCertificateRow> {
  requireArea(actor, "certificates");
  const id = newId();
  const serial = certificateSerial(randomBytes(10));

  await withTransaction(async (trx) => {
    const user = await trx.selectFrom("users").select(["id", "display_name", "certificate_name"]).where("id", "=", input.userId).executeTakeFirst();
    if (!user) throw notFound("Learner not found", "USER_NOT_FOUND");
    const course = await trx.selectFrom("courses").select(["id", "title", "certificate_template_id"]).where("id", "=", input.courseId).executeTakeFirst();
    if (!course) throw notFound("Course not found", "COURSE_NOT_FOUND");

    const existing = await trx.selectFrom("certificates").select("id").where("user_id", "=", user.id).where("course_id", "=", course.id).executeTakeFirst();
    if (existing) throw conflict("This learner already has a certificate for this course (edit or reissue it instead)", "CERTIFICATE_EXISTS");

    const instructors = input.instructorNames?.length
      ? input.instructorNames
      : (
          await trx
            .selectFrom("course_staff as s")
            .innerJoin("users as u", "u.id", "s.user_id")
            .select("u.display_name")
            .where("s.course_id", "=", course.id)
            .where("s.listed", "=", true)
            .orderBy("s.position")
            .execute()
        ).map((i) => i.display_name);

    const tpl = await resolveTemplateForCourse(course.id, input.templateId ?? course.certificate_template_id, trx);
    await trx
      .insertInto("certificates")
      .values({
        id,
        serial,
        user_id: user.id,
        course_id: course.id,
        enrollment_id: null,
        learner_name: input.learnerName?.trim() || user.certificate_name || user.display_name,
        course_title: input.courseTitle?.trim() || course.title,
        instructor_names: instructors,
        template_id: tpl.id,
        template_snapshot: JSON.stringify({ design: tpl.design, sizePreset: tpl.sizePreset, widthPt: tpl.widthPt, heightPt: tpl.heightPt }),
      })
      .execute();

    await audit({ actorId: actor.id, action: "certificate.manual_issue", entityType: "certificate", entityId: id, ip: meta.ip, data: { serial, userId: user.id, courseId: course.id, templateId: tpl.id } }, trx);
  });

  await renderCertificate(id);
  return one(id);
}

export async function updateCertificate(
  actor: Actor,
  id: string,
  patch: {
    learnerName?: string;
    courseTitle?: string;
    instructorNames?: string[];
    issuedAt?: string;
    templateId?: string | null;
  },
  meta: RequestMeta,
): Promise<AdminCertificateRow> {
  requireArea(actor, "certificates");
  await withTransaction(async (trx) => {
    const current = await trx.selectFrom("certificates").selectAll().where("id", "=", id).forUpdate().executeTakeFirst();
    if (!current) throw notFound("Certificate not found", "CERTIFICATE_NOT_FOUND");

    const updates: Record<string, unknown> = { pdf_key: null };
    if (patch.learnerName !== undefined) updates.learner_name = patch.learnerName.trim();
    if (patch.courseTitle !== undefined) updates.course_title = patch.courseTitle.trim();
    if (patch.instructorNames !== undefined) updates.instructor_names = patch.instructorNames;
    if (patch.issuedAt !== undefined) updates.issued_at = new Date(patch.issuedAt);

    if (patch.templateId !== undefined) {
      const tpl = await resolveTemplateForCourse(current.course_id, patch.templateId, trx);
      updates.template_id = tpl.id;
      updates.template_snapshot = JSON.stringify({ design: tpl.design, sizePreset: tpl.sizePreset, widthPt: tpl.widthPt, heightPt: tpl.heightPt });
    }

    await trx.updateTable("certificates").set(updates).where("id", "=", id).execute();
    await audit({ actorId: actor.id, action: "certificate.update", entityType: "certificate", entityId: id, ip: meta.ip, data: { serial: current.serial, fields: Object.keys(patch) } }, trx);
  });

  await renderCertificate(id);
  return one(id);
}

export async function reissueCertificate(
  actor: Actor,
  id: string,
  templateId: string | null | undefined,
  meta: RequestMeta,
): Promise<AdminCertificateRow> {
  requireArea(actor, "certificates");
  await withTransaction(async (trx) => {
    const current = await trx.selectFrom("certificates").selectAll().where("id", "=", id).forUpdate().executeTakeFirst();
    if (!current) throw notFound("Certificate not found", "CERTIFICATE_NOT_FOUND");

    const tpl = await resolveTemplateForCourse(current.course_id, templateId ?? current.template_id, trx);
    await trx
      .updateTable("certificates")
      .set({
        template_id: tpl.id,
        template_snapshot: JSON.stringify({ design: tpl.design, sizePreset: tpl.sizePreset, widthPt: tpl.widthPt, heightPt: tpl.heightPt }),
        pdf_key: null,
        revoked_at: null,
        revoked_reason: null,
        revoked_by: null,
      })
      .where("id", "=", id)
      .execute();

    await audit({ actorId: actor.id, action: "certificate.reissue", entityType: "certificate", entityId: id, ip: meta.ip, data: { serial: current.serial, templateId: tpl.id } }, trx);
  });

  await renderCertificate(id);
  return one(id);
}

export async function revokeCertificate(actor: Actor, id: string, reason: string, meta: RequestMeta): Promise<AdminCertificateRow> {
  requireArea(actor, "certificates");
  await withTransaction(async (trx) => {
    const r = await trx.updateTable("certificates").set({ revoked_at: new Date(), revoked_reason: reason, revoked_by: actor.id }).where("id", "=", id).where("revoked_at", "is", null).returning(["serial", "user_id"]).executeTakeFirst();
    if (!r) {
      await one(id, trx);
      throw conflict("This certificate is already revoked", "CERTIFICATE_REVOKED");
    }
    await audit({ actorId: actor.id, action: "certificate.revoke", entityType: "certificate", entityId: id, ip: meta.ip, data: { serial: r.serial, userId: r.user_id, reason } }, trx);
  });
  return one(id);
}

export async function restoreCertificate(actor: Actor, id: string, meta: RequestMeta): Promise<AdminCertificateRow> {
  requireArea(actor, "certificates");
  await withTransaction(async (trx) => {
    const before = await trx.selectFrom("certificates").select(["revoked_reason"]).where("id", "=", id).forUpdate().executeTakeFirst();
    if (!before) throw notFound("Certificate not found", "CERTIFICATE_NOT_FOUND");
    const r = await trx.updateTable("certificates").set({ revoked_at: null, revoked_reason: null, revoked_by: null }).where("id", "=", id).where("revoked_at", "is not", null).returning(["serial", "user_id"]).executeTakeFirst();
    if (!r) throw conflict("This certificate is not revoked", "CERTIFICATE_NOT_REVOKED");
    await audit({ actorId: actor.id, action: "certificate.restore", entityType: "certificate", entityId: id, ip: meta.ip, data: { serial: r.serial, userId: r.user_id, previousReason: before.revoked_reason } }, trx);
  });
  return one(id);
}
