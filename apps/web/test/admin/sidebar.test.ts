import { describe, expect, it } from "vitest";
import type { AdminArea, AdminSession, UserRole } from "@open-lms/types";
import { ADMIN_AREAS } from "@open-lms/types";
import { activeNavHref, areaForPath, consoleTitle, visibleNav } from "@/components/admin/shell/nav";
import { protectionOf } from "@/lib/admin-ops";
import { resolveRange } from "@/components/admin/ops/overview";

// The same table the API serves (apps/api/src/domain/admin-permissions.ts).
const AREAS: Record<Exclude<UserRole, "LEARNER">, AdminArea[]> = {
  SUPER_ADMIN: [...ADMIN_AREAS],
  ADMIN: [
    "overview", "courses", "learners", "grading", "orders", "plans", "coupons",
    "certificates", "moderation", "staff", "employees", "departments", "tasks",
    "recruitment", "tuition", "settings", "audit",
  ],
  SUPPORT: ["overview", "courses", "learners", "grading", "orders", "certificates", "moderation", "tasks"],
  FINANCE: ["overview", "orders", "plans", "coupons", "tasks"],
  INSTRUCTOR: ["overview", "courses", "grading", "tasks"],
};
const session = (role: Exclude<UserRole, "LEARNER">): AdminSession => ({
  role,
  permissions: Object.fromEntries(ADMIN_AREAS.map((a) => [a, AREAS[role].includes(a)])) as AdminSession["permissions"],
  isSuperAdmin: role === "SUPER_ADMIN",
  allCourses: role === "SUPER_ADMIN" || role === "ADMIN" || role === "SUPPORT",
});
const labels = (s: AdminSession) => visibleNav(s).flatMap((g) => g.items.map((i) => i.label));
const groups = (s: AdminSession) => visibleNav(s).map((g) => g.label);

describe("permission-filtered sidebar", () => {
  it("shows SUPER_ADMIN every area including dynamic roles and permissions", () => {
    expect(groups(session("SUPER_ADMIN"))).toEqual([null, "Teaching", "Learners", "Commerce", "Organization & Tasks", "Recruitment & Applications", "Academy"]);
    const l = labels(session("SUPER_ADMIN"));
    expect(l).toContain("Role Management");
    expect(l).toContain("Permission Management");
    expect(l).toContain("Task Management");
    expect(l).toContain("Video Security");
    expect(l).toContain("Security & Settings");
    expect(l).toContain("Activity Logs");
  });
  it("shows an instructor only their teaching areas and tasks", () => {
    expect(labels(session("INSTRUCTOR"))).toEqual(["Overview", "Courses", "Grading", "Task Management"]);
    expect(groups(session("INSTRUCTOR"))).toEqual([null, "Teaching", "Organization & Tasks"]);
  });
  it("shows finance commerce and tasks while dropping unrelated groups", () => {
    expect(labels(session("FINANCE"))).toEqual(["Overview", "Orders", "Plans and bundles", "Coupons", "Task Management"]);
    expect(groups(session("FINANCE"))).not.toContain("Academy");
  });
  it("shows support learners and orders but never settings or staff", () => {
    const l = labels(session("SUPPORT"));
    expect(l).toContain("Learners");
    expect(l).toContain("Categories");
    expect(l).not.toContain("Security & Settings");
    expect(l).not.toContain("Staff");
    expect(l).not.toContain("Coupons");
  });
  it("titles the console Teach for instructors", () => {
    expect(consoleTitle("INSTRUCTOR")).toBe("Teach");
    expect(consoleTitle("SUPPORT")).toBe("Admin");
  });
});

describe("routing helpers", () => {
  const nav = visibleNav(session("ADMIN"));
  it("highlights the deepest matching area, and Overview only on /admin", () => {
    expect(activeNavHref("/admin", nav)).toBe("/admin");
    expect(activeNavHref("/admin/learners", nav)).toBe("/admin/learners");
    expect(activeNavHref("/admin/courses/abc/curriculum", nav)).toBe("/admin/courses");
    expect(activeNavHref("/admin/coursesx", nav)).toBeNull();
  });
  it("maps a path to the area it needs", () => {
    expect(areaForPath("/admin")).toBe("overview");
    expect(areaForPath("/admin/settings")).toBe("settings");
    expect(areaForPath("/admin/orders/123")).toBe("orders");
    expect(areaForPath("/admin/categories")).toBe("courses");
    expect(areaForPath("/admin/unknown")).toBeNull();
  });
});

describe("role limits and ranges", () => {
  it("mirrors the API protection rule", () => {
    const support = { id: "s", role: "SUPPORT" as const };
    expect(protectionOf(support, { id: "s", role: "SUPPORT" })).toBe("SELF_ACTION");
    expect(protectionOf(support, { id: "x", role: "LEARNER" })).toBeNull();
    expect(protectionOf(support, { id: "x", role: "INSTRUCTOR" })).toBeNull();
    expect(protectionOf(support, { id: "x", role: "FINANCE" })).toBe("TARGET_PROTECTED");
    expect(protectionOf({ id: "a", role: "ADMIN" }, { id: "b", role: "ADMIN" })).toBe("TARGET_PROTECTED");
  });
  it("resolves overview ranges and rejects broken custom ones", () => {
    const now = new Date(2026, 9, 26);
    expect(resolveRange("7", "", "", now)).toMatchObject({ preset: "7", from: "2026-10-20", to: "2026-10-26", error: null });
    expect(resolveRange("bogus", "", "", now)).toMatchObject({ preset: "30", from: "2026-09-27" });
    expect(resolveRange("custom", "2026-10-10", "2026-10-01", now).error).toBeTruthy();
    expect(resolveRange("custom", "2024-01-01", "2026-01-01", now).error).toMatch(/366/);
    expect(resolveRange("custom", "2026-10-01", "2026-10-10", now)).toMatchObject({ from: "2026-10-01", to: "2026-10-10", error: null });
  });
});
