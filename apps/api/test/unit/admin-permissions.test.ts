import { ADMIN_AREAS, type AdminArea, type UserRole } from "@open-lms/types";
import { describe, expect, it } from "vitest";
import { canOpenArea, canRefund, hasPermission, isOperator, permissionsFor, seesAllCourses } from "../../src/domain/admin-permissions";

describe("admin areas by role", () => {
  it("lets SUPER_ADMIN open every area", () => {
    for (const a of ADMIN_AREAS) expect(canOpenArea("SUPER_ADMIN", a)).toBe(true);
  });

  it("lets ADMIN open operational areas except dynamic roles and permissions management", () => {
    expect(canOpenArea("ADMIN", "roles")).toBe(false);
    expect(canOpenArea("ADMIN", "permissions")).toBe(false);
    expect(canOpenArea("ADMIN", "settings")).toBe(true);
    expect(canOpenArea("ADMIN", "audit")).toBe(true);
  });

  it("keeps learners out of /admin entirely", () => {
    for (const a of ADMIN_AREAS) expect(canOpenArea("LEARNER", a)).toBe(false);
    expect(isOperator("LEARNER")).toBe(false);
  });

  const only: Record<Exclude<UserRole, "SUPER_ADMIN" | "ADMIN" | "LEARNER">, AdminArea[]> = {
    INSTRUCTOR: ["overview", "courses", "grading", "tasks"],
    SUPPORT: ["overview", "courses", "learners", "grading", "orders", "certificates", "moderation", "tasks"],
    FINANCE: ["overview", "orders", "plans", "coupons", "tasks"],
  };
  for (const [role, areas] of Object.entries(only) as [keyof typeof only, AdminArea[]][]) {
    it(`${role} opens exactly ${areas.join(", ")}`, () => {
      expect(ADMIN_AREAS.filter((a) => canOpenArea(role, a))).toEqual(areas);
    });
  }

  it("never lets INSTRUCTOR/SUPPORT/FINANCE reach settings, staff, roles, permissions, or audit log", () => {
    for (const role of ["INSTRUCTOR", "SUPPORT", "FINANCE"] as const) {
      for (const a of ["settings", "staff", "roles", "permissions", "audit"] as const) expect(canOpenArea(role, a)).toBe(false);
    }
  });

  it("builds the permission map the web app hides its sidebar with", () => {
    const p = permissionsFor("FINANCE");
    expect(Object.keys(p).sort()).toEqual([...ADMIN_AREAS].sort());
    expect(p.orders).toBe(true);
    expect(p.courses).toBe(false);
  });

  it("only SUPER_ADMIN, ADMIN and SUPPORT see every course; only SUPER_ADMIN, ADMIN and FINANCE refund", () => {
    expect(["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE", "INSTRUCTOR"].filter((r) => seesAllCourses(r as UserRole))).toEqual(["SUPER_ADMIN", "ADMIN", "SUPPORT"]);
    expect(["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE", "INSTRUCTOR"].filter((r) => canRefund(r as UserRole))).toEqual(["SUPER_ADMIN", "ADMIN", "FINANCE"]);
  });

  it("denies users.impersonate for normal ADMIN by default while allowing SUPER_ADMIN", () => {
    expect(hasPermission({ role: "SUPER_ADMIN" }, "users.impersonate")).toBe(true);
    expect(hasPermission({ role: "ADMIN" }, "users.impersonate")).toBe(false);
    expect(hasPermission({ role: "SUPPORT" }, "users.impersonate")).toBe(false);
    expect(hasPermission({ role: "LEARNER" }, "users.impersonate")).toBe(false);
  });
});
