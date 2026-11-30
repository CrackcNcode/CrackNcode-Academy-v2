import type {
  AdminApplicationDetailDto,
  AdminApplicationRowDto,
  ApplicationDto,
  ApplicationStatus,
  ApplicationType,
  OnboardingProfilesDto,
  RecruitmentPublicConfig,
  RecruitmentSettingsAdmin,
  RecruitmentStatsDto,
} from "@open-lms/types";
import type { Helpers } from "./helpers";

export interface SaveApplicationPayload {
  type: ApplicationType;
  fullName: string;
  email: string;
  phone: string;
  formData: Record<string, unknown>;
  documents?: { fieldKey: string; mediaUploadId: string }[];
  saveAsDraft?: boolean;
}

export interface AdminApplicationListQuery {
  q?: string;
  type?: ApplicationType;
  status?: ApplicationStatus;
  reviewerId?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export function recruitmentEndpoints(h: Helpers) {
  return {
    recruitment: {
      config: () => h.get<RecruitmentPublicConfig>("/recruitment/config"),
      myProfiles: () => h.get<OnboardingProfilesDto>("/recruitment/my-profiles"),
      myApplications: () => h.get<ApplicationDto[]>("/recruitment/applications"),
      myApplication: (id: string) => h.get<ApplicationDto>(`/recruitment/applications/${encodeURIComponent(id)}`),
      saveOrSubmit: (body: SaveApplicationPayload) => h.post<ApplicationDto>("/recruitment/applications", body),
      respond: (id: string, body: { response: string; documents?: { fieldKey: string; mediaUploadId: string }[] }) =>
        h.post<ApplicationDto>(`/recruitment/applications/${encodeURIComponent(id)}/respond`, body),
      withdraw: (id: string) => h.post<ApplicationDto>(`/recruitment/applications/${encodeURIComponent(id)}/withdraw`, {}),
      downloadDocument: (id: string, docId: string) =>
        h.get<{ url: string; fileName: string }>(
          `/recruitment/applications/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}/download`,
        ),
    },
    adminRecruitment: {
      stats: () => h.get<RecruitmentStatsDto>("/admin/recruitment/stats"),
      list: (q: AdminApplicationListQuery = {}) =>
        h.get<{ items: AdminApplicationRowDto[]; total: number }>("/admin/recruitment/applications", {
          q: q.q,
          type: q.type,
          status: q.status,
          reviewerId: q.reviewerId,
          from: q.from,
          to: q.to,
          limit: q.limit,
          offset: q.offset,
        }),
      exportCsv: (q: Omit<AdminApplicationListQuery, "limit" | "offset"> = {}) =>
        h.download("/admin/recruitment/applications/export.csv", {
          q: q.q,
          type: q.type,
          status: q.status,
          reviewerId: q.reviewerId,
          from: q.from,
          to: q.to,
        }),
      get: (id: string) => h.get<AdminApplicationDetailDto>(`/admin/recruitment/applications/${encodeURIComponent(id)}`),
      updateStatus: (
        id: string,
        body: {
          status: ApplicationStatus;
          applicantMessage?: string | null;
          interviewAt?: string | null;
          interviewLink?: string | null;
          interviewNotes?: string | null;
        },
      ) => h.patch<AdminApplicationDetailDto>(`/admin/recruitment/applications/${encodeURIComponent(id)}/status`, body),
      assignReviewer: (id: string, reviewerId: string | null) =>
        h.patch<AdminApplicationDetailDto>(`/admin/recruitment/applications/${encodeURIComponent(id)}/reviewer`, { reviewerId }),
      addNote: (id: string, note: string) =>
        h.post<AdminApplicationDetailDto>(`/admin/recruitment/applications/${encodeURIComponent(id)}/notes`, { note }),
      downloadDocument: (id: string, docId: string) =>
        h.get<{ url: string; fileName: string }>(
          `/admin/recruitment/applications/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}/download`,
        ),
      settings: () => h.get<RecruitmentSettingsAdmin>("/admin/recruitment/settings"),
      updateSettings: (body: Partial<Omit<RecruitmentSettingsAdmin, "updatedAt">>) =>
        h.patch<RecruitmentSettingsAdmin>("/admin/recruitment/settings", body),
    },
  };
}
