/** Recruitment / Join Our Team shared domain types. */
import type { UserSummary } from "./index";

export type ApplicationType = "TUTOR" | "INSTRUCTOR" | "AFFILIATE" | "CAMPUS_AMBASSADOR";

export const APPLICATION_TYPES = [
  "TUTOR",
  "INSTRUCTOR",
  "AFFILIATE",
  "CAMPUS_AMBASSADOR",
] as const satisfies readonly ApplicationType[];

export type ApplicationStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "SHORTLISTED"
  | "INTERVIEW_SCHEDULED"
  | "INFO_REQUIRED"
  | "APPROVED"
  | "REJECTED"
  | "WITHDRAWN";

export const APPLICATION_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "SHORTLISTED",
  "INTERVIEW_SCHEDULED",
  "INFO_REQUIRED",
  "APPROVED",
  "REJECTED",
  "WITHDRAWN",
] as const satisfies readonly ApplicationStatus[];

export interface ApplicationTypeConfig {
  enabled: boolean;
  requireInterview: boolean;
  instructions: string;
  instructionsBn: string;
  confirmationMessage: string;
  confirmationMessageBn: string;
  requiredFields: string[];
  defaultReviewerId: string | null;
}

export interface RecruitmentPublicConfig {
  applicationsOpen: boolean;
  maxFileSizeBytes: number;
  acceptedFileTypes: string[];
  types: Record<ApplicationType, Pick<ApplicationTypeConfig, "enabled" | "requireInterview" | "instructions" | "instructionsBn" | "confirmationMessage" | "confirmationMessageBn" | "requiredFields">>;
}

export interface RecruitmentSettingsAdmin {
  applicationsOpen: boolean;
  maxFileSizeBytes: number;
  acceptedFileTypes: string[];
  notifyOnStatusChange: boolean;
  types: Record<ApplicationType, ApplicationTypeConfig>;
  updatedAt: string;
}

export interface ApplicationDocumentDto {
  id: string;
  fieldKey: string;
  mediaUploadId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface ApplicationHistoryDto {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  actor: UserSummary | null;
  applicantMessage: string | null;
  createdAt: string;
}

export interface ApplicationInternalNoteDto {
  id: string;
  author: UserSummary;
  note: string;
  createdAt: string;
}

export interface ApplicationNotificationDto {
  id: string;
  eventType: string;
  subject: string;
  body: string;
  emailSent: boolean;
  emailMode: string | null;
  createdAt: string;
}

export interface ApplicationDto {
  id: string;
  applicationCode: string;
  userId: string;
  type: ApplicationType;
  status: ApplicationStatus;
  fullName: string;
  email: string;
  phone: string;
  formData: Record<string, unknown>;
  assignedReviewer: UserSummary | null;
  interviewAt: string | null;
  interviewNotes: string | null;
  interviewLink: string | null;
  applicantMessage: string | null;
  applicantResponse: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  documents: ApplicationDocumentDto[];
  history: ApplicationHistoryDto[];
}

export interface AdminApplicationRowDto {
  id: string;
  applicationCode: string;
  userId: string;
  applicant: UserSummary;
  type: ApplicationType;
  status: ApplicationStatus;
  fullName: string;
  email: string;
  phone: string;
  assignedReviewer: UserSummary | null;
  submittedAt: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface AdminApplicationDetailDto extends ApplicationDto {
  applicant: UserSummary;
  internalNotes: ApplicationInternalNoteDto[];
  notifications: ApplicationNotificationDto[];
}

export interface RecruitmentStatsDto {
  total: number;
  submitted: number;
  underReview: number;
  shortlisted: number;
  interviewScheduled: number;
  infoRequired: number;
  approved: number;
  rejected: number;
  byType: Record<ApplicationType, number>;
}

export interface OnboardingProfilesDto {
  tutor: { status: string; subjects: string[]; approvedAt: string } | null;
  affiliate: { status: string; referralCode: string; commissionRateBps: number; approvedAt: string } | null;
  campusAmbassador: { status: string; university: string | null; approvedAt: string } | null;
}
