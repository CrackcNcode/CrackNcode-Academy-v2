import { describe, expect, it } from "vitest";
import { ADMIN_AREAS } from "@open-lms/types";
import { canOpenAreaForSubject, canRefund, hasPermission, isOperator, permissionsForSubject, seesAllCourses } from "../../src/domain/admin-permissions";
import { isAdmin, isSuperAdmin, requireArea, requirePermission, requireSuperAdmin, type Actor } from "../../src/core/context";
import { protectionOf } from "../../src/services/admin-learners.service";

const makeActor = (overrides: Partial<Actor> = {}): Actor => ({
  id: "u_1",
  username: "user-1",
  displayName: "User One",
  role: "LEARNER",
  status: "ACTIVE",
  ...overrides,
});

describe("SUPER_ADMIN protection & wildcard permissions", () => {
  it("grants SUPER_ADMIN automatic access to every existing and future permission", () => {
    const sa = makeActor({ id: "sa_1", role: "SUPER_ADMIN", isSuperAdmin: true, permissionKeys: new Set() });
    expect(isSuperAdmin(sa)).toBe(true);
    expect(isAdmin(sa)).toBe(true);
    expect(hasPermission(sa, "roles.delete")).toBe(true);
    expect(hasPermission(sa, "future_module.configure")).toBe(true);
    expect(() => requireSuperAdmin(sa)).not.toThrow();
    expect(() => requirePermission(sa, "anything.whatsoever")).not.toThrow();
  });

  it("blocks ordinary ADMIN from modifying or acting on SUPER_ADMIN", () => {
    const ordinaryAdmin = { id: "admin_1", role: "ADMIN" as const };
    const superAdmin = { id: "sa_1", role: "SUPER_ADMIN" as const };
    expect(protectionOf(ordinaryAdmin, superAdmin)).toBe("TARGET_PROTECTED");
    expect(protectionOf(superAdmin, ordinaryAdmin)).toBeNull();
  });

  it("rejects non-Super-Admin from requireSuperAdmin with 403", () => {
    const ordinaryAdmin = makeActor({ id: "admin_1", role: "ADMIN", isSuperAdmin: false });
    expect(() => requireSuperAdmin(ordinaryAdmin)).toThrowError(/Only Super Admin/i);
  });
});

describe("Dynamic custom roles & deny-by-default permissions", () => {
  it("allows a custom role (e.g. Affiliate Manager) with granular permission keys without code changes", () => {
    const custom = makeActor({
      id: "emp_1",
      role: "LEARNER",
      permissionKeys: new Set(["overview.view", "tasks.view", "coupons.view"]),
    });
    expect(isOperator(custom.role, custom)).toBe(true);
    expect(canOpenAreaForSubject(custom, "tasks")).toBe(true);
    expect(canOpenAreaForSubject(custom, "coupons")).toBe(true);
    expect(canOpenAreaForSubject(custom, "settings")).toBe(false);
    expect(canOpenAreaForSubject(custom, "roles")).toBe(false);
    expect(() => requirePermission(custom, "tasks.view")).not.toThrow();
    expect(() => requirePermission(custom, "users.delete")).toThrow();
    expect(() => requireArea(custom, "settings")).toThrow();
  });

  it("denies learners with no roles or permissions by default", () => {
    const learner = makeActor({ id: "l_1", role: "LEARNER", permissionKeys: new Set() });
    expect(isOperator(learner.role, learner)).toBe(false);
    const map = permissionsForSubject(learner);
    expect(Object.values(map).every((v) => v === false)).toBe(true);
    expect(() => requirePermission(learner, "overview.view")).toThrow();
  });

  it("blocks suspended operators even when they hold permissions", () => {
    const suspended = makeActor({
      id: "sa_sus",
      role: "SUPER_ADMIN",
      status: "SUSPENDED",
      isSuperAdmin: true,
    });
    expect(() => requirePermission(suspended, "overview.view")).toThrow();
    expect(() => requireArea(suspended, "overview")).toThrow();
  });

  it("denies a dynamic-RBAC user whose role had all permissions revoked (no legacy fallback)", () => {
    const strippedAdmin = makeActor({
      id: "adm_stripped",
      role: "ADMIN",
      roles: [{ id: "role_custom", slug: "custom", name: "Custom", color: "#000", isSystem: false }],
      permissionKeys: new Set(),
    });
    expect(canOpenAreaForSubject(strippedAdmin, "settings")).toBe(false);
    expect(hasPermission(strippedAdmin, "courses.manage")).toBe(false);
    expect(() => requireArea(strippedAdmin, "settings")).toThrow();
  });
});

describe("Role-by-Role Authorization Matrix", () => {
  it("Super Admin can open every admin area", () => {
    const sa = makeActor({ id: "sa_1", role: "SUPER_ADMIN", isSuperAdmin: true, permissionKeys: new Set() });
    for (const area of ADMIN_AREAS) {
      expect(canOpenAreaForSubject(sa, area)).toBe(true);
      expect(() => requireArea(sa, area)).not.toThrow();
    }
    expect(seesAllCourses(sa.role, sa)).toBe(true);
    expect(canRefund(sa.role, sa)).toBe(true);
  });

  it("Admin only accesses assigned permissions when managed via dynamic RBAC", () => {
    const admin = makeActor({
      id: "adm_1",
      role: "ADMIN",
      roles: [{ id: "role_admin", slug: "admin", name: "Admin", color: "#2563eb", isSystem: true }],
      permissionKeys: new Set(["overview.view", "courses.manage", "certificates.manage", "users.manage"]),
    });
    expect(() => requireArea(admin, "courses")).not.toThrow();
    expect(() => requireArea(admin, "certificates")).not.toThrow();
    expect(() => requireArea(admin, "videoSecurity")).toThrow();
    expect(() => requireArea(admin, "permissions")).toThrow();
    expect(() => requireSuperAdmin(admin)).toThrow();
  });

  it("Course Manager has full course permissions and is blocked from finance/settings/roles", () => {
    const cm = makeActor({
      id: "cm_1",
      role: "LEARNER",
      roles: [{ id: "role_course_manager", slug: "course_manager", name: "Course Manager", color: "#0891b2", isSystem: false }],
      permissionKeys: new Set(["overview.view", "courses.view", "courses.create", "courses.edit", "courses.publish", "courses.manage", "grading.manage"]),
    });
    expect(seesAllCourses(cm.role, cm)).toBe(true);
    expect(() => requireArea(cm, "courses")).not.toThrow();
    expect(() => requireArea(cm, "grading")).not.toThrow();
    expect(() => requirePermission(cm, "courses.publish")).not.toThrow();
    expect(() => requireArea(cm, "orders")).toThrow();
    expect(() => requireArea(cm, "settings")).toThrow();
    expect(() => requireArea(cm, "roles")).toThrow();
  });

  it("Certificate Manager can manage certificates and is blocked from courses/orders/users", () => {
    const certMgr = makeActor({
      id: "cert_1",
      role: "LEARNER",
      roles: [{ id: "role_cert", slug: "certificate_manager", name: "Certificate Manager", color: "#10b981", isSystem: false }],
      permissionKeys: new Set(["overview.view", "certificates.view", "certificates.manage"]),
    });
    expect(() => requireArea(certMgr, "certificates")).not.toThrow();
    expect(() => requirePermission(certMgr, "certificates.manage")).not.toThrow();
    expect(() => requireArea(certMgr, "courses")).toThrow();
    expect(() => requireArea(certMgr, "orders")).toThrow();
    expect(() => requirePermission(certMgr, "users.delete")).toThrow();
  });

  it("Finance Manager can manage orders/payments/plans/coupons and is blocked from courses/videoSecurity", () => {
    const fm = makeActor({
      id: "fin_1",
      role: "FINANCE",
      roles: [{ id: "role_finance_manager", slug: "finance_manager", name: "Finance Manager", color: "#059669", isSystem: true }],
      permissionKeys: new Set(["overview.view", "orders.view", "orders.manage", "payments.view", "payments.manage", "plans.manage", "coupons.manage", "reports.export"]),
    });
    expect(canRefund(fm.role, fm)).toBe(true);
    expect(() => requireArea(fm, "orders")).not.toThrow();
    expect(() => requireArea(fm, "plans")).not.toThrow();
    expect(() => requireArea(fm, "coupons")).not.toThrow();
    expect(() => requirePermission(fm, "reports.export")).not.toThrow();
    expect(() => requireArea(fm, "courses")).toThrow();
    expect(() => requireArea(fm, "videoSecurity")).toThrow();
  });

  it("Employee only accesses assigned tasks and overview", () => {
    const emp = makeActor({
      id: "emp_1",
      role: "LEARNER",
      roles: [{ id: "role_employee", slug: "employee", name: "Employee", color: "#64748b", isSystem: false }],
      permissionKeys: new Set(["overview.view", "tasks.view", "tasks.edit"]),
    });
    expect(isOperator(emp.role, emp)).toBe(true);
    expect(() => requireArea(emp, "overview")).not.toThrow();
    expect(() => requireArea(emp, "tasks")).not.toThrow();
    expect(() => requirePermission(emp, "tasks.edit")).not.toThrow();
    expect(() => requireArea(emp, "learners")).toThrow();
    expect(() => requireArea(emp, "courses")).toThrow();
    expect(() => requireArea(emp, "settings")).toThrow();
  });
});
