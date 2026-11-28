import type { Money, UserRole, UserStatus, UserSummary } from "./index";

export type RoleStatus = "ACTIVE" | "INACTIVE";
export type EmploymentStatus = "ACTIVE" | "ON_LEAVE" | "TERMINATED";
export type TaskStatus = "PENDING" | "ASSIGNED" | "IN_PROGRESS" | "UNDER_REVIEW" | "COMPLETED" | "REJECTED" | "CANCELLED" | "OVERDUE";
export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export const TASK_STATUSES = ["PENDING", "ASSIGNED", "IN_PROGRESS", "UNDER_REVIEW", "COMPLETED", "REJECTED", "CANCELLED", "OVERDUE"] as const satisfies readonly TaskStatus[];
export const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const satisfies readonly TaskPriority[];

export interface RoleBadge {
  id: string;
  slug: string;
  name: string;
  color: string;
  isSystem: boolean;
}

export interface PermissionDto {
  id: string;
  key: string;
  module: string;
  action: string;
  description: string | null;
}

export interface RoleDto {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  color: string;
  departmentId: string | null;
  departmentName: string | null;
  isSystem: boolean;
  status: RoleStatus;
  createdBy: UserSummary | null;
  createdAt: string;
  updatedAt: string;
  permissionKeys: string[];
  userCount: number;
}

export interface PermissionHistoryDto {
  id: string;
  roleId: string;
  actor: UserSummary | null;
  addedKeys: string[];
  removedKeys: string[];
  note: string | null;
  createdAt: string;
}

export interface DepartmentDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  headUser: UserSummary | null;
  status: RoleStatus;
  employeeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeTaskStats {
  total: number;
  completed: number;
  inProgress: number;
  overdue: number;
  underReview: number;
}

export interface EmployeeDto {
  id: string;
  userId: string;
  user: UserSummary & { email: string; status: UserStatus; totpEnabled: boolean };
  employeeCode: string;
  departmentId: string | null;
  departmentName: string | null;
  jobTitle: string | null;
  employmentStatus: EmploymentStatus;
  manager: UserSummary | null;
  roles: RoleBadge[];
  hiredAt: string;
  taskStats: EmployeeTaskStats;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAttachment {
  name: string;
  url: string;
  sizeBytes?: number;
}

export interface TaskCommentDto {
  id: string;
  taskId: string;
  author: UserSummary;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDto {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  departmentId: string | null;
  departmentName: string | null;
  createdBy: UserSummary | null;
  reviewedBy: UserSummary | null;
  assignees: UserSummary[];
  dueAt: string | null;
  attachments: TaskAttachment[];
  teamVisible: boolean;
  reviewNote: string | null;
  completedAt: string | null;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ManagedUserRow extends UserSummary {
  email: string;
  status: UserStatus;
  totpEnabled: boolean;
  emailVerified: boolean;
  roles: RoleBadge[];
  departmentName: string | null;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface RoleDashboardDto {
  role: UserRole;
  isSuperAdmin: boolean;
  roles: RoleBadge[];
  permissionKeys: string[];
  summary: {
    totalUsers?: number;
    totalEmployees?: number;
    totalCourses?: number;
    publishedCourses?: number;
    draftCourses?: number;
    totalOrders?: number;
    pendingApprovals?: number;
    openReports?: number;
    revenueByCurrency?: Money[];
    myTasks?: EmployeeTaskStats;
    teamTasks?: EmployeeTaskStats;
  };
  recentTasks: TaskDto[];
  recentActivity: {
    id: string;
    action: string;
    module: string | null;
    entityType: string;
    entityId: string | null;
    actorName: string | null;
    createdAt: string;
  }[];
  employeePerformance: {
    userId: string;
    displayName: string;
    departmentName: string | null;
    completed: number;
    active: number;
    overdue: number;
  }[];
}
