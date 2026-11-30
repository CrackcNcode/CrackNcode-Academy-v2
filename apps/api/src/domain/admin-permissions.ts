/**
 * Which /admin areas each platform role can open. One table, used by the API (every
 * admin route calls requireArea) and sent to the web app so the sidebar shows only what
 * the operator may use.
 *
 *   ADMIN       everything, including settings, staff roles and the audit log
 *   SUPPORT     learners and their enrollments, certificates and moderation; every course (read)
 *   FINANCE     orders and refunds, plans and bundles, coupons
 *   INSTRUCTOR  the courses they are on the staff of, and grading for them
 *
 * Course-level rights (OWNER / EDITOR / GRADER) are checked separately by
 * services/access.service.ts (requireCourseStaff): an instructor in the "courses" area still only
 * sees and edits their own courses.
 */
import type { AdminArea, AdminPermissions, UserRole } from "@open-lms/types";
import { ADMIN_AREAS } from "@open-lms/types";

const AREAS: Record<Exclude<UserRole, "LEARNER">, readonly AdminArea[]> = {
  SUPER_ADMIN: ADMIN_AREAS,
  ADMIN: [
    "overview", "courses", "learners", "grading", "orders", "plans", "coupons",
    "certificates", "moderation", "staff", "employees", "departments", "tasks",
    "recruitment", "tuition", "settings", "audit",
  ],
  SUPPORT: ["overview", "courses", "learners", "grading", "orders", "certificates", "moderation", "tasks"],
  FINANCE: ["overview", "orders", "plans", "coupons", "tasks"],
  INSTRUCTOR: ["overview", "courses", "grading", "tasks"],
};

/** Maps each admin UI area to the granular dynamic permission keys that unlock it. */
export const AREA_PERMISSION_KEYS: Record<AdminArea, readonly string[]> = {
  overview: ["overview.view"],
  courses: ["courses.view", "courses.create", "courses.edit", "courses.publish", "courses.manage"],
  learners: ["users.view", "users.create", "users.edit", "users.manage"],
  grading: ["grading.view", "grading.approve", "grading.reject", "grading.manage"],
  orders: ["orders.view", "orders.edit", "orders.manage", "payments.view", "payments.manage"],
  plans: ["plans.view", "plans.manage", "products.view", "products.manage"],
  coupons: ["coupons.view", "coupons.manage"],
  certificates: ["certificates.view", "certificates.manage"],
  moderation: ["moderation.view", "moderation.manage"],
  staff: ["users.assign", "roles.view"],
  roles: ["roles.view", "roles.create", "roles.edit", "roles.manage"],
  permissions: ["permissions.view", "permissions.edit", "permissions.manage"],
  employees: ["employees.view", "employees.create", "employees.edit", "employees.manage"],
  departments: ["departments.view", "departments.create", "departments.edit", "departments.manage"],
  tasks: ["tasks.view", "tasks.create", "tasks.edit", "tasks.assign", "tasks.manage"],
  recruitment: ["recruitment.view", "recruitment.review", "recruitment.approve", "recruitment.settings"],
  tuition: ["tuition.view", "tuition.manage", "tuition.verify"],
  videoSecurity: ["video.security.manage"],
  settings: ["settings.view", "settings.configure", "settings.manage"],
  audit: ["audit.view", "audit.export"],
};

export const ALL_AREAS: readonly AdminArea[] = ADMIN_AREAS;

export interface PermissionSubject {
  role: UserRole;
  isSuperAdmin?: boolean;
  roles?: readonly unknown[];
  permissionKeys?: ReadonlySet<string> | readonly string[];
}

function keySet(subject: PermissionSubject): ReadonlySet<string> | null {
  if (!subject.permissionKeys) return null;
  return subject.permissionKeys instanceof Set ? subject.permissionKeys : new Set(subject.permissionKeys);
}

function usesDynamicRbac(subject: PermissionSubject, keys: ReadonlySet<string> | null): boolean {
  return (!!subject.roles && subject.roles.length > 0) || (!!keys && keys.size > 0);
}

export function hasPermission(subject: PermissionSubject, permissionKey: string): boolean {
  if (subject.role === "SUPER_ADMIN" || subject.isSuperAdmin) return true;
  const keys = keySet(subject);
  if (usesDynamicRbac(subject, keys)) return !!keys && keys.has(permissionKey);
  // Fallback for plain Actor objects in unit tests or seed users without user_roles rows.
  if (subject.role === "ADMIN") {
    return !["roles.delete", "permissions.edit", "permissions.manage", "video.security.manage", "users.impersonate"].includes(permissionKey);
  }
  if (subject.role === "INSTRUCTOR") {
    return ["overview.view", "courses.view", "courses.create", "courses.edit", "grading.view", "grading.approve", "grading.reject", "video.view", "video.upload", "video.edit"].includes(permissionKey);
  }
  if (subject.role === "SUPPORT") {
    return ["overview.view", "courses.view", "users.view", "grading.view", "certificates.view", "certificates.manage", "moderation.view", "moderation.manage", "video.view"].includes(permissionKey);
  }
  return false;
}

export function canOpenArea(role: UserRole, area: AdminArea): boolean {
  return role !== "LEARNER" && AREAS[role].includes(area);
}

export function canOpenAreaForSubject(subject: PermissionSubject, area: AdminArea): boolean {
  if (subject.role === "SUPER_ADMIN" || subject.isSuperAdmin) return true;
  const keys = keySet(subject);
  if (usesDynamicRbac(subject, keys)) {
    return !!keys && AREA_PERMISSION_KEYS[area].some((k) => keys.has(k));
  }
  return canOpenArea(subject.role, area);
}

export function permissionsFor(role: UserRole): AdminPermissions {
  return Object.fromEntries(ALL_AREAS.map((a) => [a, canOpenArea(role, a)])) as AdminPermissions;
}

export function permissionsForSubject(subject: PermissionSubject): AdminPermissions {
  return Object.fromEntries(ALL_AREAS.map((a) => [a, canOpenAreaForSubject(subject, a)])) as AdminPermissions;
}

/** Any staff role, or any user holding at least one dynamic RBAC role/permission: may open /admin. */
export function isOperator(role: UserRole, subject?: PermissionSubject): boolean {
  if (role !== "LEARNER") return true;
  if (!subject) return false;
  if (subject.isSuperAdmin) return true;
  const keys = keySet(subject);
  return !!keys && keys.size > 0;
}

/** Roles that see every course, not only the ones they are on the staff of. */
export function seesAllCourses(role: UserRole, subject?: PermissionSubject): boolean {
  if (role === "SUPER_ADMIN" || role === "ADMIN" || role === "SUPPORT") return true;
  return !!subject && (hasPermission(subject, "courses.manage") || hasPermission(subject, "courses.publish"));
}

/** Read-only access to orders: SUPPORT may look an order up, only SUPER_ADMIN, ADMIN and FINANCE refund. */
export function canRefund(role: UserRole, subject?: PermissionSubject): boolean {
  if (role === "SUPER_ADMIN" || role === "ADMIN" || role === "FINANCE") return true;
  return !!subject && (hasPermission(subject, "payments.manage") || hasPermission(subject, "orders.manage"));
}
