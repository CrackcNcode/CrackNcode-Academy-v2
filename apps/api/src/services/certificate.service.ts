/**
 * Certificates: the public verify page, the owner's PDF download and dynamic PDF rendering.
 *
 * Issuing happens on course completion (progress.service.ts) or manually by Admin
 * (admin-certificates.service.ts). Rendering reads the certificate's frozen template
 * snapshot (or resolves the course/default template) and draws A4 Landscape, A4 Portrait,
 * or Custom-sized PDFs via pdfkit.
 */
import type { Certificate, CertificateElement, CertificateFontFamily, CertificateTemplateDesign } from "@open-lms/types";
import PDFDocument from "pdfkit";
import type { Actor } from "../core/context";
import { conflict, notFound } from "../core/errors";
import { db } from "../db/kysely";
import { storage } from "../integrations/storage";
import { pdfFileName, toCertificate, verifyUrl, type CertificateRow } from "../presenters/certificate.presenter";
import { certificateRepo } from "../repositories/certificate.repository";
import { resolveTemplateForCourse } from "./certificate-templates.service";
import { academyName, getSettings } from "./settings.service";

const SERIAL = /^[A-Z0-9]{2,10}(-[A-Z0-9]{1,10}){1,5}$/;

async function findBySerial(serial: string) {
  if (!SERIAL.test(serial)) return undefined;
  return certificateRepo.bySerial(serial);
}

export async function verify(viewer: Actor | null, serial: string): Promise<Certificate> {
  const row = await findBySerial(serial);
  if (!row) throw notFound("Certificate not found");
  return toCertificate(row, viewer?.id ?? null, await academyName());
}

/** The owner's signed download URL. 409 CERTIFICATE_RENDERING until the job has run. */
export async function pdfUrl(actor: Actor, serial: string): Promise<string> {
  const row = await findBySerial(serial);
  if (!row || row.user_id !== actor.id) throw notFound("Certificate not found");
  if (row.revoked_at) throw conflict("This certificate has been revoked", "CERTIFICATE_REVOKED");
  if (!row.pdf_key) throw conflict("The certificate PDF is still being prepared", "CERTIFICATE_RENDERING");
  return storage().signedGetUrl(row.pdf_key, { downloadName: pdfFileName(row) });
}

export async function mine(actor: Actor): Promise<Certificate[]> {
  const [rows, name] = await Promise.all([certificateRepo.ownedBy(actor.id), academyName()]);
  return Promise.all(rows.map((r) => toCertificate(r, actor.id, name)));
}

/** The private object key of a certificate's PDF. */
export function pdfKey(row: Pick<CertificateRow, "serial" | "issued_at">): string {
  return `certificates/${row.issued_at.getUTCFullYear()}/${row.serial}.pdf`;
}

async function loadImageBuffers(design: CertificateTemplateDesign): Promise<Map<string, Buffer>> {
  const ids = new Set<string>();
  if (design.backgroundImageUploadId) ids.add(design.backgroundImageUploadId);
  for (const el of design.elements ?? []) {
    if (el.kind === "image" && el.uploadId) ids.add(el.uploadId);
  }
  const map = new Map<string, Buffer>();
  if (ids.size === 0) return map;
  const rows = await db.selectFrom("media_uploads").select(["id", "storage_key"]).where("id", "in", [...ids]).execute();
  await Promise.all(
    rows.map(async (r) => {
      try {
        map.set(r.id, await storage().get(r.storage_key));
      } catch {
        // Ignore missing/unreadable asset so certificate rendering still completes.
      }
    }),
  );
  return map;
}

/** Render and store one certificate's PDF (the certificates.render job). Idempotent when pdf_key is already set. */
export async function renderCertificate(certificateId: string): Promise<void> {
  const row = await certificateRepo.byId(certificateId);
  if (!row || row.pdf_key) return;
  const settings = await getSettings();

  let snap = row.template_snapshot as { design?: CertificateTemplateDesign; widthPt?: number; heightPt?: number } | null;
  if (!snap?.design) {
    const tpl = await resolveTemplateForCourse(row.course_id, row.template_id);
    snap = { design: tpl.design, widthPt: tpl.widthPt, heightPt: tpl.heightPt };
    await db
      .updateTable("certificates")
      .set({
        template_id: tpl.id,
        template_snapshot: JSON.stringify({ design: tpl.design, sizePreset: tpl.sizePreset, widthPt: tpl.widthPt, heightPt: tpl.heightPt }),
      })
      .where("id", "=", row.id)
      .execute();
  }

  const imageBuffers = snap.design ? await loadImageBuffers(snap.design) : undefined;

  const pdf = await renderPdf({
    academy: (await academyName()) || settings.academyName,
    learner: row.learner_name,
    course: row.course_title,
    instructors: row.instructor_names ?? [],
    issuedAt: row.issued_at,
    serial: row.serial,
    verifyUrl: verifyUrl(row.serial),
    signatory: settings.certificates,
    template: snap.design && snap.widthPt && snap.heightPt
      ? { widthPt: snap.widthPt, heightPt: snap.heightPt, design: snap.design, imageBuffers }
      : undefined,
  });
  const key = pdfKey(row);
  await storage().put(key, pdf, "application/pdf");
  await certificateRepo.setPdfKey(row.id, key);
}

export interface CertificatePdfInput {
  academy: string;
  learner: string;
  course: string;
  instructors: string[];
  issuedAt: Date;
  serial: string;
  verifyUrl: string;
  signatory: { signatoryName: string; signatoryTitle: string; footer: string };
  template?: {
    widthPt: number;
    heightPt: number;
    design: CertificateTemplateDesign;
    imageBuffers?: Map<string, Buffer>;
  };
}

function pdfkitFont(family: CertificateFontFamily = "Helvetica", weight?: "normal" | "bold", style?: "normal" | "italic"): string {
  const bold = weight === "bold";
  const italic = style === "italic";
  if (family === "Times-Roman") {
    if (bold && italic) return "Times-BoldItalic";
    if (bold) return "Times-Bold";
    if (italic) return "Times-Italic";
    return "Times-Roman";
  }
  if (family === "Courier") {
    if (bold && italic) return "Courier-BoldOblique";
    if (bold) return "Courier-Bold";
    if (italic) return "Courier-Oblique";
    return "Courier";
  }
  if (bold && italic) return "Helvetica-BoldOblique";
  if (bold) return "Helvetica-Bold";
  if (italic) return "Helvetica-Oblique";
  return "Helvetica";
}

function replacePlaceholders(raw: string, input: CertificatePdfInput, issued: string): string {
  return raw
    .replace(/\{\{student_name\}\}/gi, input.learner)
    .replace(/\{\{course_name\}\}/gi, input.course)
    .replace(/\{\{issue_date\}\}/gi, issued)
    .replace(/\{\{certificate_id\}\}/gi, input.serial)
    .replace(/\{\{instructor_name\}\}/gi, input.instructors.length ? input.instructors.join(", ") : input.academy)
    .replace(/\{\{academy_name\}\}/gi, input.academy)
    .replace(/\{\{verify_url\}\}/gi, input.verifyUrl);
}

function drawTemplatePdf(doc: PDFKit.PDFDocument, input: CertificatePdfInput, issued: string) {
  const tpl = input.template!;
  const { widthPt: W, heightPt: H, design, imageBuffers } = tpl;

  // Background color
  doc.rect(0, 0, W, H).fill(design.backgroundColor || "#FFFFFF");

  // Background image
  if (design.backgroundImageUploadId && imageBuffers?.has(design.backgroundImageUploadId)) {
    try {
      doc.image(imageBuffers.get(design.backgroundImageUploadId)!, 0, 0, { width: W, height: H });
    } catch {
      // Unsupported image format fallback
    }
  }

  // Border
  if (design.borderEnabled) {
    const bw = Math.max(1, Math.min(20, design.borderWidth || 3));
    const bc = design.borderColor || "#10131C";
    doc.save();
    doc.lineWidth(bw).strokeColor(bc).rect(20, 20, W - 40, H - 40).stroke();
    if (design.borderStyle === "double" || design.borderStyle === "ornate") {
      doc.lineWidth(Math.max(0.75, bw / 3)).strokeColor(design.accentColor || bc).rect(30, 30, W - 60, H - 60).stroke();
    }
    if (design.borderStyle === "ornate") {
      const c = 18;
      doc.lineWidth(2).strokeColor(design.accentColor || bc);
      for (const [cx, cy, dx, dy] of [[20, 20, 1, 1], [W - 20, 20, -1, 1], [20, H - 20, 1, -1], [W - 20, H - 20, -1, -1]] as const) {
        doc.moveTo(cx, cy + dy * c).lineTo(cx, cy).lineTo(cx + dx * c, cy).stroke();
      }
    }
    doc.restore();
  }

  // Elements
  for (const el of (design.elements ?? []) as CertificateElement[]) {
    if (el.kind === "image") {
      const buf = el.uploadId ? imageBuffers?.get(el.uploadId) : undefined;
      if (buf) {
        try {
          doc.save();
          if (el.opacity !== undefined) doc.opacity(Math.max(0.05, Math.min(1, el.opacity)));
          doc.image(buf, el.x, el.y, { fit: [el.width, el.height], align: "center", valign: "center" });
          doc.restore();
        } catch {
          // Ignore unsupported image bytes
        }
      }
      continue;
    }

    const content = replacePlaceholders(el.text ?? "", input, issued);
    if (!content) continue;
    doc.save();
    if (el.opacity !== undefined) doc.opacity(Math.max(0.05, Math.min(1, el.opacity)));
    doc
      .font(pdfkitFont(el.fontFamily, el.fontWeight, el.fontStyle))
      .fontSize(el.fontSize ?? 14)
      .fillColor(el.color || "#10131C")
      .text(content, el.x, el.y, {
        width: Math.max(40, el.width),
        align: el.align ?? "left",
        lineBreak: true,
      });
    doc.restore();
  }
}

/** Renders a certificate PDF (from dynamic template when present, or built-in landscape A4 fallback). */
export function renderPdf(input: CertificatePdfInput): Promise<Buffer> {
  const doc = input.template
    ? new PDFDocument({
        size: [input.template.widthPt, input.template.heightPt],
        margin: 0,
        info: { Title: `Certificate ${input.serial}`, Author: input.academy, Subject: input.course },
      })
    : new PDFDocument({
        size: "A4",
        layout: "landscape",
        margin: 0,
        info: { Title: `Certificate ${input.serial}`, Author: input.academy, Subject: input.course },
      });

  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const issued = input.issuedAt.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

  if (input.template) {
    drawTemplatePdf(doc, input, issued);
    doc.end();
    return done;
  }

  const W = doc.page.width;
  const H = doc.page.height;
  const ink = "#1f2937";
  const muted = "#6b7280";
  const accent = "#1d4ed8";
  const centered = (text: string, y: number, font: string, size: number, color = ink) => {
    doc.font(font).fontSize(size).fillColor(color).text(text, 60, y, { width: W - 120, align: "center", lineBreak: true });
  };

  doc.lineWidth(3).strokeColor(accent).rect(24, 24, W - 48, H - 48).stroke();
  doc.lineWidth(0.75).strokeColor(muted).rect(34, 34, W - 68, H - 68).stroke();

  centered(input.academy, 70, "Helvetica-Bold", 18, accent);
  centered("Certificate of completion", 120, "Helvetica-Bold", 34);
  centered("This certifies that", 185, "Helvetica", 13, muted);
  centered(input.learner, 210, "Helvetica-Bold", 30);
  centered("has completed the course", 262, "Helvetica", 13, muted);
  centered(input.course, 287, "Helvetica-Bold", 22);
  if (input.instructors.length) centered(`Taught by ${input.instructors.join(", ")}`, 335, "Helvetica-Oblique", 12, muted);

  const baseY = H - 150;
  doc.font("Helvetica").fontSize(11).fillColor(ink).text(`Issued ${issued}`, 80, baseY, { width: 260 });
  doc.font("Helvetica").fontSize(10).fillColor(muted).text(`Serial ${input.serial}`, 80, baseY + 18, { width: 260 });
  doc.font("Helvetica").fontSize(9).fillColor(muted).text(`Verify at ${input.verifyUrl}`, 80, baseY + 34, { width: 320 });

  if (input.signatory.signatoryName) {
    const x = W - 340;
    doc.lineWidth(0.75).strokeColor(ink).moveTo(x, baseY + 10).lineTo(x + 260, baseY + 10).stroke();
    doc.font("Helvetica-Bold").fontSize(11).fillColor(ink).text(input.signatory.signatoryName, x, baseY + 16, { width: 260, align: "center" });
    if (input.signatory.signatoryTitle) doc.font("Helvetica").fontSize(10).fillColor(muted).text(input.signatory.signatoryTitle, x, baseY + 32, { width: 260, align: "center" });
  }
  if (input.signatory.footer) centered(input.signatory.footer, H - 70, "Helvetica", 9, muted);

  doc.end();
  return done;
}
