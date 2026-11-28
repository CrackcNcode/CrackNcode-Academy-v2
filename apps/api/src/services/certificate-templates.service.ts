/**
 * Dynamic Certificate Templates: 4 ready-made presets (Modern, Minimal, Premium, Classic),
 * CRUD, duplication, default-template resolution per course/academy, and media URL hydration.
 */
import type {
  CertificateElement,
  CertificatePreset,
  CertificateSizePreset,
  CertificateTemplateDesign,
  CertificateTemplateDto,
  CreateCertificateTemplateInput,
  UpdateCertificateTemplateInput,
} from "@open-lms/types";
import { requireArea, type Actor, type RequestMeta } from "../core/context";
import { withTransaction } from "../core/effects";
import { badRequest, notFound } from "../core/errors";
import { newId } from "../core/ids";
import { db, type Executor } from "../db/kysely";
import { loadMedia } from "../presenters/media.presenter";
import { audit } from "./audit.service";

export const A4_LANDSCAPE = { widthPt: 842, heightPt: 595 } as const;
export const A4_PORTRAIT = { widthPt: 595, heightPt: 842 } as const;

export function presetElements(preset: CertificatePreset): CertificateTemplateDesign {
  const palettes: Record<CertificatePreset, { bg: string; border: string; accent: string; ink: string; muted: string; borderStyle: "single" | "double" | "ornate"; font: "Helvetica" | "Times-Roman" }> = {
    MODERN: { bg: "#FFFFFF", border: "#ED002B", accent: "#ED002B", ink: "#10131C", muted: "#64748B", borderStyle: "single", font: "Helvetica" },
    MINIMAL: { bg: "#FAFAFA", border: "#10131C", accent: "#10131C", ink: "#10131C", muted: "#6B7280", borderStyle: "single", font: "Helvetica" },
    PREMIUM: { bg: "#090E16", border: "#D4AF37", accent: "#ED002B", ink: "#FFF5F5", muted: "#CBD5E1", borderStyle: "ornate", font: "Times-Roman" },
    CLASSIC: { bg: "#FFFDF7", border: "#1E3A8A", accent: "#B45309", ink: "#1F2937", muted: "#4B5563", borderStyle: "double", font: "Times-Roman" },
  };
  const p = palettes[preset];
  const elements: CertificateElement[] = [
    { id: "el-academy", kind: "text", x: 71, y: 54, width: 700, height: 28, text: "{{academy_name}}", fontFamily: p.font, fontSize: 16, fontWeight: "bold", color: p.accent, align: "center" },
    { id: "el-title", kind: "text", x: 71, y: 102, width: 700, height: 48, text: "CERTIFICATE OF COMPLETION", fontFamily: p.font, fontSize: 30, fontWeight: "bold", color: p.ink, align: "center" },
    { id: "el-intro", kind: "text", x: 121, y: 168, width: 600, height: 24, text: "This proudly certifies that", fontFamily: p.font, fontSize: 13, fontWeight: "normal", color: p.muted, align: "center" },
    { id: "el-student", kind: "text", x: 71, y: 204, width: 700, height: 48, text: "{{student_name}}", fontFamily: p.font, fontSize: 32, fontWeight: "bold", color: p.ink, align: "center" },
    { id: "el-completed", kind: "text", x: 121, y: 266, width: 600, height: 24, text: "has successfully completed the course", fontFamily: p.font, fontSize: 13, fontWeight: "normal", color: p.muted, align: "center" },
    { id: "el-course", kind: "text", x: 71, y: 300, width: 700, height: 40, text: "{{course_name}}", fontFamily: p.font, fontSize: 22, fontWeight: "bold", color: p.accent, align: "center" },
    { id: "el-instructor", kind: "text", x: 121, y: 350, width: 600, height: 24, text: "Instructor: {{instructor_name}}", fontFamily: p.font, fontSize: 12, fontStyle: "italic", color: p.muted, align: "center" },
    { id: "el-date", kind: "text", x: 72, y: 455, width: 250, height: 22, text: "Issued: {{issue_date}}", fontFamily: p.font, fontSize: 11, color: p.ink, align: "left" },
    { id: "el-serial", kind: "text", x: 72, y: 478, width: 280, height: 20, text: "Certificate ID: {{certificate_id}}", fontFamily: "Courier", fontSize: 10, color: p.muted, align: "left" },
    { id: "el-verify", kind: "text", x: 72, y: 498, width: 340, height: 18, text: "Verify: {{verify_url}}", fontFamily: p.font, fontSize: 9, color: p.muted, align: "left" },
    { id: "el-sig-label", kind: "text", x: 520, y: 478, width: 250, height: 20, text: "Authorized Signature", fontFamily: p.font, fontSize: 11, fontWeight: "bold", color: p.ink, align: "center" },
  ];
  return {
    backgroundColor: p.bg,
    backgroundImageUploadId: null,
    backgroundImageUrl: null,
    borderEnabled: true,
    borderColor: p.border,
    borderWidth: preset === "MINIMAL" ? 2 : 4,
    borderStyle: p.borderStyle,
    accentColor: p.accent,
    elements,
  };
}

function collectUploadIds(design: CertificateTemplateDesign): string[] {
  const ids = new Set<string>();
  if (design.backgroundImageUploadId) ids.add(design.backgroundImageUploadId);
  for (const el of design.elements ?? []) {
    if (el.kind === "image" && el.uploadId) ids.add(el.uploadId);
  }
  return [...ids];
}

async function hydrateDesigns(designs: CertificateTemplateDesign[], exec: Executor = db): Promise<CertificateTemplateDesign[]> {
  const allIds = new Set<string>();
  for (const d of designs) {
    for (const id of collectUploadIds(d)) allIds.add(id);
  }
  if (allIds.size === 0) return designs;
  const media = await loadMedia([...allIds], exec);
  return designs.map((d) => ({
    ...d,
    backgroundImageUrl: d.backgroundImageUploadId ? (media.get(d.backgroundImageUploadId)?.url ?? d.backgroundImageUrl ?? null) : (d.backgroundImageUrl ?? null),
    elements: (d.elements ?? []).map((el) =>
      el.kind === "image" && el.uploadId
        ? { ...el, imageUrl: media.get(el.uploadId)?.url ?? el.imageUrl ?? null }
        : el,
    ),
  }));
}

function toDto(row: {
  id: string;
  name: string;
  preset: string;
  size_preset: string;
  width_pt: number;
  height_pt: number;
  design: unknown;
  is_default: boolean;
  created_at: Date;
  updated_at: Date;
}, design: CertificateTemplateDesign): CertificateTemplateDto {
  return {
    id: row.id,
    name: row.name,
    preset: row.preset as CertificatePreset,
    sizePreset: row.size_preset as CertificateSizePreset,
    widthPt: row.width_pt,
    heightPt: row.height_pt,
    design,
    isDefault: row.is_default,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

/** Seed the 4 ready-made presets (Modern, Minimal, Premium, Classic) once if table is empty. */
export async function ensureDefaultTemplates(exec: Executor = db): Promise<void> {
  const existing = await exec.selectFrom("certificate_templates").select("id").limit(1).executeTakeFirst();
  if (existing) return;
  const presets: { preset: CertificatePreset; name: string; isDefault: boolean }[] = [
    { preset: "MODERN", name: "CrackNCode Modern", isDefault: true },
    { preset: "MINIMAL", name: "Clean Minimal", isDefault: false },
    { preset: "PREMIUM", name: "Dark Gold Premium", isDefault: false },
    { preset: "CLASSIC", name: "Academic Classic", isDefault: false },
  ];
  for (const p of presets) {
    await exec
      .insertInto("certificate_templates")
      .values({
        id: newId(),
        name: p.name,
        preset: p.preset,
        size_preset: "A4_LANDSCAPE",
        width_pt: A4_LANDSCAPE.widthPt,
        height_pt: A4_LANDSCAPE.heightPt,
        design: JSON.stringify(presetElements(p.preset)),
        is_default: p.isDefault,
      })
      .execute();
  }
}

export async function listTemplates(actor: Actor): Promise<CertificateTemplateDto[]> {
  requireArea(actor, "certificates");
  await ensureDefaultTemplates();
  const rows = await db
    .selectFrom("certificate_templates")
    .selectAll()
    .orderBy("is_default", "desc")
    .orderBy("updated_at", "desc")
    .execute();
  const hydrated = await hydrateDesigns(rows.map((r) => (r.design ?? presetElements("MODERN")) as CertificateTemplateDesign));
  return rows.map((r, i) => toDto(r, hydrated[i]!));
}

export async function getTemplateById(id: string, exec: Executor = db): Promise<CertificateTemplateDto | null> {
  const row = await exec.selectFrom("certificate_templates").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) return null;
  const [design] = await hydrateDesigns([(row.design ?? presetElements("MODERN")) as CertificateTemplateDesign], exec);
  return toDto(row, design!);
}

export async function resolveTemplateForCourse(
  courseId: string | null | undefined,
  overrideTemplateId?: string | null,
  exec: Executor = db,
): Promise<CertificateTemplateDto> {
  await ensureDefaultTemplates(exec);
  if (overrideTemplateId) {
    const found = await getTemplateById(overrideTemplateId, exec);
    if (found) return found;
  }
  if (courseId) {
    const course = await exec.selectFrom("courses").select("certificate_template_id").where("id", "=", courseId).executeTakeFirst();
    if (course?.certificate_template_id) {
      const found = await getTemplateById(course.certificate_template_id, exec);
      if (found) return found;
    }
  }
  const def = await exec.selectFrom("certificate_templates").selectAll().where("is_default", "=", true).orderBy("updated_at", "desc").executeTakeFirst();
  if (def) {
    const [design] = await hydrateDesigns([(def.design ?? presetElements("MODERN")) as CertificateTemplateDesign], exec);
    return toDto(def, design!);
  }
  const first = await exec.selectFrom("certificate_templates").selectAll().orderBy("created_at", "asc").executeTakeFirstOrThrow();
  const [design] = await hydrateDesigns([(first.design ?? presetElements("MODERN")) as CertificateTemplateDesign], exec);
  return toDto(first, design!);
}

function normalizeDimensions(sizePreset: CertificateSizePreset, widthPt: number, heightPt: number) {
  if (sizePreset === "A4_LANDSCAPE") return A4_LANDSCAPE;
  if (sizePreset === "A4_PORTRAIT") return A4_PORTRAIT;
  return {
    widthPt: Math.min(2400, Math.max(300, Math.round(widthPt))),
    heightPt: Math.min(2400, Math.max(300, Math.round(heightPt))),
  };
}

export async function createTemplate(actor: Actor, input: CreateCertificateTemplateInput, meta: RequestMeta): Promise<CertificateTemplateDto> {
  requireArea(actor, "certificates");
  const id = newId();
  const dims = normalizeDimensions(input.sizePreset, input.widthPt, input.heightPt);
  await withTransaction(async (trx) => {
    if (input.isDefault) {
      await trx.updateTable("certificate_templates").set({ is_default: false }).where("is_default", "=", true).execute();
    }
    await trx
      .insertInto("certificate_templates")
      .values({
        id,
        name: input.name.trim(),
        preset: input.preset,
        size_preset: input.sizePreset,
        width_pt: dims.widthPt,
        height_pt: dims.heightPt,
        design: JSON.stringify(input.design),
        is_default: !!input.isDefault,
        created_by: actor.id,
      })
      .execute();
    await audit({ actorId: actor.id, action: "certificate_template.create", entityType: "certificate_template", entityId: id, ip: meta.ip, data: { name: input.name.trim(), preset: input.preset } }, trx);
  });
  return (await getTemplateById(id))!;
}

export async function updateTemplate(actor: Actor, id: string, input: UpdateCertificateTemplateInput, meta: RequestMeta): Promise<CertificateTemplateDto> {
  requireArea(actor, "certificates");
  const current = await db.selectFrom("certificate_templates").selectAll().where("id", "=", id).executeTakeFirst();
  if (!current) throw notFound("Certificate template not found");

  const sizePreset = (input.sizePreset ?? current.size_preset) as CertificateSizePreset;
  const dims = normalizeDimensions(sizePreset, input.widthPt ?? current.width_pt, input.heightPt ?? current.height_pt);

  await withTransaction(async (trx) => {
    if (input.isDefault) {
      await trx.updateTable("certificate_templates").set({ is_default: false }).where("id", "!=", id).execute();
    }
    await trx
      .updateTable("certificate_templates")
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.preset !== undefined ? { preset: input.preset } : {}),
        size_preset: sizePreset,
        width_pt: dims.widthPt,
        height_pt: dims.heightPt,
        ...(input.design !== undefined ? { design: JSON.stringify(input.design) } : {}),
        ...(input.isDefault !== undefined ? { is_default: input.isDefault } : {}),
        updated_at: new Date(),
      })
      .where("id", "=", id)
      .execute();
    await audit({ actorId: actor.id, action: "certificate_template.update", entityType: "certificate_template", entityId: id, ip: meta.ip }, trx);
  });
  return (await getTemplateById(id))!;
}

export async function duplicateTemplate(actor: Actor, id: string, meta: RequestMeta): Promise<CertificateTemplateDto> {
  requireArea(actor, "certificates");
  const current = await getTemplateById(id);
  if (!current) throw notFound("Certificate template not found");
  return createTemplate(
    actor,
    {
      name: `${current.name} (Copy)`.slice(0, 120),
      preset: current.preset,
      sizePreset: current.sizePreset,
      widthPt: current.widthPt,
      heightPt: current.heightPt,
      design: current.design,
      isDefault: false,
    },
    meta,
  );
}

export async function deleteTemplate(actor: Actor, id: string, meta: RequestMeta): Promise<void> {
  requireArea(actor, "certificates");
  const current = await db.selectFrom("certificate_templates").select(["id", "is_default"]).where("id", "=", id).executeTakeFirst();
  if (!current) throw notFound("Certificate template not found");
  const total = await db.selectFrom("certificate_templates").select((eb) => eb.fn.countAll<number>().as("c")).executeTakeFirstOrThrow();
  if (Number(total.c) <= 1) throw badRequest("At least one certificate template must remain");
  await withTransaction(async (trx) => {
    await trx.deleteFrom("certificate_templates").where("id", "=", id).execute();
    if (current.is_default) {
      const next = await trx.selectFrom("certificate_templates").select("id").orderBy("updated_at", "desc").limit(1).executeTakeFirst();
      if (next) await trx.updateTable("certificate_templates").set({ is_default: true }).where("id", "=", next.id).execute();
    }
    await audit({ actorId: actor.id, action: "certificate_template.delete", entityType: "certificate_template", entityId: id, ip: meta.ip }, trx);
  });
}
