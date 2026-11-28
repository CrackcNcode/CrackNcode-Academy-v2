"use client";

import { useRef, useState } from "react";
import type {
  CertificateElement,
  CertificatePreset,
  CertificateTemplateDesign,
} from "@open-lms/types";
import { cn } from "@open-lms/ui";

export const PLACEHOLDERS = [
  { key: "{{student_name}}", label: "Student Name" },
  { key: "{{course_name}}", label: "Course Name" },
  { key: "{{issue_date}}", label: "Issue Date" },
  { key: "{{certificate_id}}", label: "Certificate ID" },
  { key: "{{instructor_name}}", label: "Instructor Name" },
  { key: "{{academy_name}}", label: "Academy Name" },
  { key: "{{verify_url}}", label: "Verify URL" },
] as const;

export interface CertificatePreviewData {
  studentName: string;
  courseName: string;
  issueDate: string;
  certificateId: string;
  instructorName: string;
  academyName: string;
  verifyUrl: string;
}

export const SAMPLE_PREVIEW_DATA: CertificatePreviewData = {
  studentName: "Arman Tamim",
  courseName: "Full-Stack Web & API Engineering",
  issueDate: "November 29, 2026",
  certificateId: "CNC-2026-8F4A92",
  instructorName: "CrackNCode Academic Team",
  academyName: "CrackNCode Academy",
  verifyUrl: "https://academy.crackncode.com/verify/CNC-2026-8F4A92",
};

export function createPresetDesign(preset: CertificatePreset): CertificateTemplateDesign {
  const palettes: Record<
    CertificatePreset,
    { bg: string; border: string; accent: string; ink: string; muted: string; borderStyle: "single" | "double" | "ornate"; font: "Helvetica" | "Times-Roman" }
  > = {
    MODERN: { bg: "#FFFFFF", border: "#ED002B", accent: "#ED002B", ink: "#10131C", muted: "#64748B", borderStyle: "single", font: "Helvetica" },
    MINIMAL: { bg: "#FAFAFA", border: "#10131C", accent: "#10131C", ink: "#10131C", muted: "#6B7280", borderStyle: "single", font: "Helvetica" },
    PREMIUM: { bg: "#090E16", border: "#D4AF37", accent: "#ED002B", ink: "#FFF5F5", muted: "#CBD5E1", borderStyle: "ornate", font: "Times-Roman" },
    CLASSIC: { bg: "#FFFDF7", border: "#1E3A8A", accent: "#B45309", ink: "#1F2937", muted: "#4B5563", borderStyle: "double", font: "Times-Roman" },
  };
  const p = palettes[preset];
  return {
    backgroundColor: p.bg,
    backgroundImageUploadId: null,
    backgroundImageUrl: null,
    borderEnabled: true,
    borderColor: p.border,
    borderWidth: preset === "MINIMAL" ? 2 : 4,
    borderStyle: p.borderStyle,
    accentColor: p.accent,
    elements: [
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
    ],
  };
}

export function resolveCertificateText(raw: string, data: CertificatePreviewData): string {
  return raw
    .replace(/\{\{student_name\}\}/gi, data.studentName)
    .replace(/\{\{course_name\}\}/gi, data.courseName)
    .replace(/\{\{issue_date\}\}/gi, data.issueDate)
    .replace(/\{\{certificate_id\}\}/gi, data.certificateId)
    .replace(/\{\{instructor_name\}\}/gi, data.instructorName)
    .replace(/\{\{academy_name\}\}/gi, data.academyName)
    .replace(/\{\{verify_url\}\}/gi, data.verifyUrl);
}

function cssFont(family?: CertificateElement["fontFamily"]) {
  if (family === "Times-Roman") return "Georgia, 'Times New Roman', serif";
  if (family === "Courier") return "var(--font-mono), ui-monospace, monospace";
  return "var(--font-sans), system-ui, sans-serif";
}

/**
 * Interactive or read-only certificate canvas scaled cleanly from PDF points (`widthPt` x `heightPt`).
 */
export function CertificateCanvas({
  design,
  widthPt,
  heightPt,
  data = SAMPLE_PREVIEW_DATA,
  resolvePlaceholders = true,
  editable = false,
  selectedId = null,
  onSelect,
  onMoveElement,
  scale = 0.85,
  className,
}: {
  design: CertificateTemplateDesign;
  widthPt: number;
  heightPt: number;
  data?: CertificatePreviewData;
  resolvePlaceholders?: boolean;
  editable?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onMoveElement?: (id: string, x: number, y: number) => void;
  scale?: number;
  className?: string;
}) {
  const dragRef = useRef<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const onPointerDown = (e: React.PointerEvent, el: CertificateElement) => {
    if (!editable) return;
    e.stopPropagation();
    onSelect?.(el.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { id: el.id, startX: e.clientX, startY: e.clientY, origX: el.x, origY: el.y };
    setDraggingId(el.id);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!editable || !dragRef.current) return;
    const dx = (e.clientX - dragRef.current.startX) / scale;
    const dy = (e.clientY - dragRef.current.startY) / scale;
    const nextX = Math.max(0, Math.min(widthPt - 20, Math.round(dragRef.current.origX + dx)));
    const nextY = Math.max(0, Math.min(heightPt - 20, Math.round(dragRef.current.origY + dy)));
    onMoveElement?.(dragRef.current.id, nextX, nextY);
  };

  const onPointerUp = () => {
    dragRef.current = null;
    setDraggingId(null);
  };

  return (
    <div
      className={cn("relative max-w-full overflow-hidden shadow-lg print:shadow-none", className)}
      style={{
        width: widthPt * scale,
        height: heightPt * scale,
      }}
      onClick={() => editable && onSelect?.(null)}
    >
      <div
        className="relative origin-top-left select-none"
        style={{
          width: widthPt,
          height: heightPt,
          transform: `scale(${scale})`,
          backgroundColor: design.backgroundColor || "#FFFFFF",
          backgroundImage: design.backgroundImageUrl ? `url(${design.backgroundImageUrl})` : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        {/* Borders */}
        {design.borderEnabled ? (
          <>
            <div
              className="pointer-events-none absolute"
              style={{
                inset: 20,
                border: `${design.borderWidth || 3}px solid ${design.borderColor || "#10131C"}`,
              }}
            />
            {design.borderStyle === "double" || design.borderStyle === "ornate" ? (
              <div
                className="pointer-events-none absolute"
                style={{
                  inset: 30,
                  border: `${Math.max(1, Math.round((design.borderWidth || 3) / 3))}px solid ${design.accentColor || design.borderColor}`,
                }}
              />
            ) : null}
            {design.borderStyle === "ornate" ? (
              <>
                <span className="pointer-events-none absolute left-5 top-5 size-5 border-l-4 border-t-4" style={{ borderColor: design.accentColor }} />
                <span className="pointer-events-none absolute right-5 top-5 size-5 border-r-4 border-t-4" style={{ borderColor: design.accentColor }} />
                <span className="pointer-events-none absolute bottom-5 left-5 size-5 border-b-4 border-l-4" style={{ borderColor: design.accentColor }} />
                <span className="pointer-events-none absolute bottom-5 right-5 size-5 border-b-4 border-r-4" style={{ borderColor: design.accentColor }} />
              </>
            ) : null}
          </>
        ) : null}

        {/* Elements */}
        {design.elements.map((el) => {
          const isSelected = editable && selectedId === el.id;
          const isDragging = draggingId === el.id;
          const textValue = resolvePlaceholders ? resolveCertificateText(el.text ?? "", data) : (el.text ?? "");

          return (
            <div
              key={el.id}
              onPointerDown={(e) => onPointerDown(e, el)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              style={{
                position: "absolute",
                left: el.x,
                top: el.y,
                width: el.width,
                minHeight: el.height,
                opacity: el.opacity ?? 1,
                cursor: editable ? (isDragging ? "grabbing" : "grab") : "default",
              }}
              className={cn(
                "transition-shadow",
                editable && "hover:outline hover:outline-1 hover:outline-dashed hover:outline-primary/60",
                isSelected && "outline outline-2 outline-primary bg-primary/5",
              )}
            >
              {el.kind === "image" ? (
                el.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={el.imageUrl}
                    alt={el.imageRole ?? "Certificate asset"}
                    className="pointer-events-none size-full object-contain"
                    style={{ height: el.height }}
                  />
                ) : (
                  <div
                    className="flex size-full items-center justify-center rounded border border-dashed border-muted-foreground/50 bg-muted/30 text-[11px] text-muted-foreground"
                    style={{ height: el.height }}
                  >
                    {el.imageRole ?? "Image"}
                  </div>
                )
              ) : (
                <div
                  style={{
                    fontFamily: cssFont(el.fontFamily),
                    fontSize: el.fontSize ?? 14,
                    fontWeight: el.fontWeight ?? "normal",
                    fontStyle: el.fontStyle ?? "normal",
                    color: el.color || "#10131C",
                    textAlign: el.align ?? "left",
                    lineHeight: 1.25,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {textValue}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
