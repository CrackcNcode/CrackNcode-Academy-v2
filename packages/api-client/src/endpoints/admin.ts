/** Admin operations endpoints (admin.routes.ts). See docs/api/rest-contract.md "Admin: operations". */
import type {
  AdminCertificateRow, AdminDownloadRow, AdminEnrollment, AdminLearnerDetail, AdminSession, AdminStats, AdminUserRow, AuditEntry,
  AuthResult, CertificateTemplateDto, CreateCertificateTemplateInput, DepartmentDto, EmployeeDto, EmploymentStatus, ImpersonationSessionRow, IntegrationStatus,
  LmsSettings, ManagedUserRow, Page, PermissionDto, PermissionHistoryDto, RoleDashboardDto, RoleDto, RoleStatus, StaffRow,
  StartImpersonationInput, TaskAttachment, TaskCommentDto, TaskDto, TaskPriority, TaskStatus, UpdateCertificateTemplateInput, UserRole, UserStatus,
  VideoAccessLogDto, VideoAccessSeverity, VideoPlaybackSessionDto, VideoSecuritySettings,
} from "@open-lms/types";
import { enc, type Helpers, type PageQuery } from "./helpers";

export interface StatsRangeQuery {
  /** Local dates (YYYY-MM-DD) in the analytics time zone; default the last 30 days. */
  from?: string;
  to?: string;
}

export interface AdminLearnersQuery extends PageQuery {
  q?: string;
  status?: UserStatus;
}

export interface AdminGrantInput {
  courseId: string;
  /** ISO timestamp in the future, or null / omitted for lifetime access. */
  validUntil?: string | null;
  note?: string | null;
}

export interface AdminStaffQuery extends PageQuery {
  role?: Exclude<UserRole, "LEARNER">;
  q?: string;
}

export interface AdminAuditQuery extends PageQuery {
  /** A prefix: "enrollment." matches every enrollment action. */
  action?: string;
  module?: string;
  actorId?: string;
  entityType?: string;
  entityId?: string;
}

/** Any subset of the settings groups; inside a group, any subset of its fields. */
export type AdminSettingsPatch = {
  [K in Exclude<keyof LmsSettings, "learning">]?: LmsSettings[K] extends Record<string, unknown> ? Partial<LmsSettings[K]> : LmsSettings[K];
} & {
  learning?: Partial<Omit<LmsSettings["learning"], "offline">> & { offline?: Partial<LmsSettings["learning"]["offline"]> };
};

export function adminEndpoints(h: Helpers) {
  const { get, post, put, patch, del, pq, download } = h;
  const learner = (id: string) => `/admin/learners/${enc(id)}`;
  return {
    admin: {
      /** The operator session. 403 FORBIDDEN_AREA for learners. */
      me: (signal?: AbortSignal) => get<AdminSession>("/admin/me", undefined, signal),
      dashboard: () => get<RoleDashboardDto>("/admin/dashboard"),
      stats: (q?: StatsRangeQuery) => get<AdminStats>("/admin/stats", pq(q)),
      /** The daily series as a CSV file. */
      statsCsv: (q?: StatsRangeQuery) => download("/admin/stats.csv", pq(q)),

      learners: (q?: AdminLearnersQuery) => get<Page<AdminUserRow>>("/admin/learners", pq(q)),
      learner: (id: string) => get<AdminLearnerDetail>(learner(id)),
      grantEnrollment: (userId: string, body: AdminGrantInput) => post<AdminEnrollment>(`${learner(userId)}/enrollments`, body),
      revokeEnrollment: (enrollmentId: string, reason: string) => post<AdminEnrollment>(`/admin/enrollments/${enc(enrollmentId)}/revoke`, { reason }),
      setEnrollmentValidUntil: (enrollmentId: string, validUntil: string | null) => patch<AdminEnrollment>(`/admin/enrollments/${enc(enrollmentId)}`, { validUntil }),
      /** The learner's offline downloads (mobile app), newest first. */
      learnerDownloads: (userId: string, q?: PageQuery) => get<Page<AdminDownloadRow>>(`${learner(userId)}/downloads`, pq(q)),
      /** The app deletes the copy at its next check. 409 DOWNLOAD_REVOKED. */
      revokeDownload: (downloadId: string) => post<AdminDownloadRow>(`/admin/downloads/${enc(downloadId)}/revoke`, {}),
      suspend: (userId: string, body: { days: number; reason: string }) => post<AdminUserRow>(`${learner(userId)}/suspend`, body),
      unsuspend: (userId: string) => post<AdminUserRow>(`${learner(userId)}/unsuspend`),
      ban: (userId: string, reason: string) => post<AdminUserRow>(`${learner(userId)}/ban`, { reason }),
      unban: (userId: string) => post<AdminUserRow>(`${learner(userId)}/unban`),
      /** ADMIN only. 409 SUBSCRIPTION_ACTIVE until the learner's subscription is cancelled. */
      erase: (userId: string, reason: string) => post(`${learner(userId)}/erase`, { reason }),

      certificates: (q?: PageQuery & { q?: string }) => get<Page<AdminCertificateRow>>("/admin/certificates", pq(q)),
      issueCertificate: (body: { userId: string; courseId: string; learnerName?: string; courseTitle?: string; instructorNames?: string[]; templateId?: string | null }) =>
        post<AdminCertificateRow>("/admin/certificates", body),
      updateCertificate: (id: string, body: { learnerName?: string; courseTitle?: string; instructorNames?: string[]; issuedAt?: string; templateId?: string | null }) =>
        patch<AdminCertificateRow>(`/admin/certificates/${enc(id)}`, body),
      reissueCertificate: (id: string, templateId?: string | null) =>
        post<AdminCertificateRow>(`/admin/certificates/${enc(id)}/reissue`, templateId !== undefined ? { templateId } : {}),
      revokeCertificate: (id: string, reason: string) => post<AdminCertificateRow>(`/admin/certificates/${enc(id)}/revoke`, { reason }),
      restoreCertificate: (id: string) => post<AdminCertificateRow>(`/admin/certificates/${enc(id)}/restore`),

      certificateTemplates: () => get<CertificateTemplateDto[]>("/admin/certificate-templates"),
      createCertificateTemplate: (body: CreateCertificateTemplateInput) => post<CertificateTemplateDto>("/admin/certificate-templates", body),
      updateCertificateTemplate: (id: string, body: UpdateCertificateTemplateInput) => patch<CertificateTemplateDto>(`/admin/certificate-templates/${enc(id)}`, body),
      duplicateCertificateTemplate: (id: string) => post<CertificateTemplateDto>(`/admin/certificate-templates/${enc(id)}/duplicate`),
      deleteCertificateTemplate: (id: string) => del(`/admin/certificate-templates/${enc(id)}`),

      staff: (q?: AdminStaffQuery) => get<Page<StaffRow>>("/admin/staff", pq(q)),
      /** 409 LAST_ADMIN, USER_INACTIVE; 403 CANNOT_CHANGE_OWN_ROLE. */
      changeRole: (userId: string, role: UserRole) => patch<StaffRow>(`/admin/staff/${enc(userId)}`, { role }),

      settings: () => get<LmsSettings>("/admin/settings"),
      updateSettings: (body: AdminSettingsPatch) => patch<LmsSettings>("/admin/settings", body),
      integrations: () => get<IntegrationStatus>("/admin/integrations"),
      testEvs: () => post<{ ok: boolean; message: string }>("/admin/integrations/evs/test"),

      audit: (q?: AdminAuditQuery) => get<Page<AuditEntry>>("/admin/audit", pq(q)),

      // Dynamic RBAC, User Management, Org & Task Management
      roles: (opts?: { status?: "ACTIVE" | "INACTIVE" }) =>
        get<RoleDto[]>(`/admin/rbac/roles${opts?.status ? `?status=${enc(opts.status)}` : ""}`),
      createRole: (body: { name: string; description?: string | null; color?: string; departmentId?: string | null; permissionKeys?: string[] }) =>
        post<RoleDto>("/admin/rbac/roles", body),
      updateRole: (id: string, body: { name?: string; description?: string | null; color?: string; departmentId?: string | null; status?: RoleStatus }) =>
        patch<RoleDto>(`/admin/rbac/roles/${enc(id)}`, body),
      duplicateRole: (id: string, body?: { name?: string }) => post<RoleDto>(`/admin/rbac/roles/${enc(id)}/duplicate`, body ?? {}),
      deleteRole: (id: string) => del(`/admin/rbac/roles/${enc(id)}`),

      permissions: () => get<PermissionDto[]>("/admin/rbac/permissions"),
      createPermission: (body: { module: string; action: string; description?: string }) => post<PermissionDto>("/admin/rbac/permissions", body),
      setRolePermissions: (id: string, body: { permissionKeys: string[]; note?: string }) =>
        put<RoleDto>(`/admin/rbac/roles/${enc(id)}/permissions`, body),
      copyRolePermissions: (id: string, sourceRoleId: string) =>
        post<RoleDto>(`/admin/rbac/roles/${enc(id)}/permissions/copy`, { sourceRoleId }),
      permissionHistory: (id: string) => get<PermissionHistoryDto[]>(`/admin/rbac/roles/${enc(id)}/history`),

      managedUsers: (q?: { q?: string; status?: UserStatus; roleId?: string; limit?: number }) => get<ManagedUserRow[]>("/admin/rbac/users", pq(q)),
      createManagedUser: (body: {
        email: string; username: string; displayName: string; password: string;
        roleIds?: string[]; departmentId?: string | null; jobTitle?: string | null; createEmployeeProfile?: boolean;
      }) => post<ManagedUserRow>("/admin/rbac/users", body),
      setUserRoles: (userId: string, roleIds: string[]) => put<ManagedUserRow>(`/admin/rbac/users/${enc(userId)}/roles`, { roleIds }),
      setUserStatus: (userId: string, action: "SUSPEND" | "ACTIVATE" | "DELETE") => post(`/admin/rbac/users/${enc(userId)}/status`, { action }),

      startImpersonation: (body: StartImpersonationInput) =>
        h.http.request<AuthResult>("POST", "/admin/impersonate/start", { body, withCredentials: true }),
      impersonationHistory: (limit = 50) => get<ImpersonationSessionRow[]>("/admin/impersonation-history", pq({ limit })),

      departments: () => get<DepartmentDto[]>("/admin/org/departments"),
      createDepartment: (body: { name: string; description?: string | null; headUserId?: string | null }) =>
        post<DepartmentDto>("/admin/org/departments", body),
      updateDepartment: (id: string, body: { name?: string; description?: string | null; headUserId?: string | null; status?: RoleStatus }) =>
        patch<DepartmentDto>(`/admin/org/departments/${enc(id)}`, body),
      deleteDepartment: (id: string) => del(`/admin/org/departments/${enc(id)}`),

      employees: (q?: { departmentId?: string; status?: EmploymentStatus; q?: string }) => get<EmployeeDto[]>("/admin/org/employees", pq(q)),
      employee: (id: string) => get<EmployeeDto>(`/admin/org/employees/${enc(id)}`),
      createEmployee: (body: {
        userId?: string; email?: string; username?: string; displayName?: string; password?: string;
        departmentId?: string | null; jobTitle?: string | null; managerUserId?: string | null; roleIds?: string[];
      }) => post<EmployeeDto>("/admin/org/employees", body),
      updateEmployee: (id: string, body: { departmentId?: string | null; jobTitle?: string | null; employmentStatus?: EmploymentStatus; managerUserId?: string | null }) =>
        patch<EmployeeDto>(`/admin/org/employees/${enc(id)}`, body),

      tasks: (q?: { status?: TaskStatus; priority?: TaskPriority; departmentId?: string; assigneeId?: string; q?: string }) =>
        get<TaskDto[]>("/admin/tasks", pq(q)),
      createTask: (body: {
        title: string; description?: string | null; priority?: TaskPriority; departmentId?: string | null;
        dueAt?: string | null; assigneeIds?: string[]; attachments?: TaskAttachment[]; teamVisible?: boolean;
      }) => post<TaskDto>("/admin/tasks", body),
      updateTask: (id: string, body: {
        title?: string; description?: string | null; status?: TaskStatus; priority?: TaskPriority;
        departmentId?: string | null; dueAt?: string | null; assigneeIds?: string[]; teamVisible?: boolean; reviewNote?: string | null;
      }) => patch<TaskDto>(`/admin/tasks/${enc(id)}`, body),
      taskComments: (id: string) => get<TaskCommentDto[]>(`/admin/tasks/${enc(id)}/comments`),
      addTaskComment: (id: string, body: string) => post<TaskCommentDto>(`/admin/tasks/${enc(id)}/comments`, { body }),

      videoSecurity: () => get<VideoSecuritySettings>("/admin/video/security"),
      updateVideoSecurity: (body: {
        watermark?: Partial<VideoSecuritySettings["watermark"]>;
        playback?: Partial<VideoSecuritySettings["playback"]>;
        drm?: Partial<VideoSecuritySettings["drm"]>;
      }) => patch<VideoSecuritySettings>("/admin/video/security", body),
      videoSessions: (q?: { userId?: string; activeOnly?: boolean; limit?: number }) =>
        get<VideoPlaybackSessionDto[]>("/admin/video/sessions", pq(q)),
      revokeVideoSession: (sessionId: string, reason?: string) =>
        post<void>(`/admin/video/sessions/${enc(sessionId)}/revoke`, reason ? { reason } : {}),
      videoAccessLogs: (q?: { userId?: string; itemId?: string; severity?: VideoAccessSeverity; eventType?: string; limit?: number }) =>
        get<VideoAccessLogDto[]>("/admin/video/access-logs", pq(q)),
    },
  };
}
