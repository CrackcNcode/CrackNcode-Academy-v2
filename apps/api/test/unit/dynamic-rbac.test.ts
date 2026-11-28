import { describe, expect, it } from "vitest";
import { canOpenAreaForSubject, hasPermission, isOperator, permissionsForSubject } from "../../src/domain/admin-permissions";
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
});
