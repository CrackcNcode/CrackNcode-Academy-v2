export type CertificatePreset = "MODERN" | "MINIMAL" | "PREMIUM" | "CLASSIC";
export type CertificateSizePreset = "A4_LANDSCAPE" | "A4_PORTRAIT" | "CUSTOM";
export type CertificateElementKind = "text" | "image";
export type CertificateFontFamily = "Helvetica" | "Times-Roman" | "Courier";
export type CertificateTextAlign = "left" | "center" | "right";
export type CertificateImageRole = "LOGO" | "AUTH_SIGNATURE" | "INSTRUCTOR_SIGNATURE" | "SEAL" | "CUSTOM";

export interface CertificateElement {
  id: string;
  kind: CertificateElementKind;
  /** X position in points from left edge. */
  x: number;
  /** Y position in points from top edge. */
  y: number;
  width: number;
  height: number;
  /** Text content (supports {{student_name}}, {{course_name}}, {{issue_date}}, {{certificate_id}}, {{instructor_name}}, {{academy_name}}, {{verify_url}}). */
  text?: string;
  fontFamily?: CertificateFontFamily;
  fontSize?: number;
  fontWeight?: "normal" | "bold";
  fontStyle?: "normal" | "italic";
  color?: string;
  align?: CertificateTextAlign;
  letterSpacing?: number;
  /** Image fields (when kind === "image"). */
  imageRole?: CertificateImageRole;
  uploadId?: string | null;
  imageUrl?: string | null;
  opacity?: number;
}

export interface CertificateTemplateDesign {
  backgroundColor: string;
  backgroundImageUploadId?: string | null;
  backgroundImageUrl?: string | null;
  borderEnabled: boolean;
  borderColor: string;
  borderWidth: number;
  borderStyle: "single" | "double" | "ornate";
  accentColor: string;
  elements: CertificateElement[];
}

export interface CertificateTemplateDto {
  id: string;
  name: string;
  preset: CertificatePreset;
  sizePreset: CertificateSizePreset;
  widthPt: number;
  heightPt: number;
  design: CertificateTemplateDesign;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCertificateTemplateInput {
  name: string;
  preset: CertificatePreset;
  sizePreset: CertificateSizePreset;
  widthPt: number;
  heightPt: number;
  design: CertificateTemplateDesign;
  isDefault?: boolean;
}

export type UpdateCertificateTemplateInput = Partial<CreateCertificateTemplateInput>;
