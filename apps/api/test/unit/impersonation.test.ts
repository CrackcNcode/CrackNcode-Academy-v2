import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor, RequestMeta } from "../../src/core/context";
import { signAccessToken } from "../../src/security/tokens";

const mockUsers = new Map<string, Record<string, unknown>>();
const mockSessions = new Map<string, Record<string, unknown>>();
const mockAuditEntries: Record<string, unknown>[] = [];

vi.mock("../../src/core/effects", () => ({
  withTransaction: async <T>(fn: (trx: unknown) => Promise<T>) => fn({}),
}));

vi.mock("../../src/services/audit.service", () => ({
  audit: vi.fn(async (entry: Record<string, unknown>) => {
    mockAuditEntries.push(entry);
  }),
}));

vi.mock("../../src/presenters/user.presenter", () => ({
  toMe: vi.fn(async (u: Record<string, unknown>) => ({
    id: u.id,
    username: u.username,
    displayName: u.display_name,
    email: u.email,
    role: u.role,
    status: u.status,
    canOpenAdmin: u.role !== "LEARNER",
  })),
}));

vi.mock("../../src/repositories/rbac.repository", () => ({
  rbacRepo: {
    loadActorAccess: vi.fn(async (userId: string) => {
      const u = mockUsers.get(userId);
      const isSuper = u?.role === "SUPER_ADMIN";
      return { isSuperAdmin: isSuper, roles: [], permissionKeys: [] };
    }),
  },
}));

vi.mock("../../src/repositories/user.repository", () => ({
  userRepo: {
    findById: vi.fn(async (id: string) => mockUsers.get(id)),
    findAuthById: vi.fn(async (id: string) => mockUsers.get(id)),
  },
}));

vi.mock("../../src/repositories/impersonation.repository", () => ({
  impersonationRepo: {
    insert: vi.fn(async (row: Record<string, unknown>) => {
      mockSessions.set(row.id as string, { ...row, created_at: new Date(), ended_at: null, ended_reason: null });
    }),
    findById: vi.fn(async (id: string) => mockSessions.get(id)),
    findActiveById: vi.fn(async (id: string) => {
      const s = mockSessions.get(id);
      if (!s || s.ended_at || (s.expires_at as Date) <= new Date()) return undefined;
      return s;
    }),
    findActiveByTokenHash: vi.fn(async (hash: string) => {
      for (const s of mockSessions.values()) {
        if (s.token_hash === hash && !s.ended_at && (s.expires_at as Date) > new Date()) return s;
      }
      return undefined;
    }),
    endSession: vi.fn(async (id: string, reason: string) => {
      const s = mockSessions.get(id);
      if (s && !s.ended_at) {
        s.ended_at = new Date();
        s.ended_reason = reason;
      }
    }),
    endActiveForAdmin: vi.fn(async (adminId: string, reason: string) => {
      for (const s of mockSessions.values()) {
        if (s.admin_user_id === adminId && !s.ended_at) {
          s.ended_at = new Date();
          s.ended_reason = reason;
        }
      }
    }),
    listRecent: vi.fn(async () => Array.from(mockSessions.values())),
  },
}));

import { authenticate } from "../../src/middleware/auth";
import { endImpersonationByToken, resolveActiveImpersonationForAdmin, startImpersonation } from "../../src/services/impersonation.service";

const META: RequestMeta = { requestId: "req-1", ip: "127.0.0.1", userAgent: "vitest" };

function actorFor(id: string): Actor {
  const u = mockUsers.get(id)!;
  return {
    id,
    username: u.username as string,
    displayName: u.display_name as string,
    role: u.role as Actor["role"],
    status: u.status as Actor["status"],
    isSuperAdmin: u.role === "SUPER_ADMIN",
  };
}

describe("impersonation service & middleware", () => {
  beforeEach(() => {
    mockUsers.clear();
    mockSessions.clear();
    mockAuditEntries.length = 0;

    mockUsers.set("sa1", { id: "sa1", username: "super1", display_name: "Super One", email: "sa1@example.com", role: "SUPER_ADMIN", status: "ACTIVE", token_version: 1 });
    mockUsers.set("sa2", { id: "sa2", username: "super2", display_name: "Super Two", email: "sa2@example.com", role: "SUPER_ADMIN", status: "ACTIVE", token_version: 1 });
    mockUsers.set("adm1", { id: "adm1", username: "admin1", display_name: "Normal Admin", email: "adm1@example.com", role: "ADMIN", status: "ACTIVE", token_version: 1 });
    mockUsers.set("stu1", { id: "stu1", username: "student1", display_name: "Student One", email: "stu1@example.com", role: "LEARNER", status: "ACTIVE", token_version: 1 });
    mockUsers.set("susp1", { id: "susp1", username: "susp1", display_name: "Suspended", email: "susp1@example.com", role: "LEARNER", status: "SUSPENDED", suspended_until: null, token_version: 1 });
    mockUsers.set("ban1", { id: "ban1", username: "ban1", display_name: "Banned", email: "ban1@example.com", role: "LEARNER", status: "BANNED", token_version: 1 });
  });

  it("enforces role restrictions and target protections", async () => {
    await expect(startImpersonation(actorFor("stu1"), { targetUserId: "stu1", reason: "No access" }, META)).rejects.toThrow();
    await expect(startImpersonation(actorFor("adm1"), { targetUserId: "stu1", reason: "Normal admin blocked" }, META)).rejects.toThrow(/permission/i);
    await expect(startImpersonation(actorFor("sa1"), { targetUserId: "sa2", reason: "Another super admin" }, META)).rejects.toThrow(/Super Admin/i);
    await expect(startImpersonation(actorFor("sa1"), { targetUserId: "sa1", reason: "Self" }, META)).rejects.toThrow(/own account/i);
    await expect(startImpersonation(actorFor("sa1"), { targetUserId: "ban1", reason: "Banned" }, META)).rejects.toThrow(/banned/i);

    const susp = await startImpersonation(actorFor("sa1"), { targetUserId: "susp1", reason: "Check suspended student" }, META);
    expect(susp.user.id).toBe("susp1");
    expect(susp.impersonation?.mode).toBe("READ_ONLY");
  });

  it("blocks mutations in READ_ONLY mode and sensitive routes in INTERACTIVE mode, and restores session on exit", async () => {
    const started = await startImpersonation(actorFor("sa1"), { targetUserId: "stu1", reason: "Inspect dashboard", mode: "READ_ONLY" }, META);
    expect(mockAuditEntries.some((e) => e.action === "impersonation.start")).toBe(true);

    // Read-only GET succeeds
    const getReq = { headers: { authorization: `Bearer ${started.accessToken}` }, method: "GET", originalUrl: "/api/my/summary", ip: "127.0.0.1" } as never;
    const next = vi.fn();
    await authenticate(getReq, {} as never, next);
    expect(next).toHaveBeenCalledTimes(1);

    // Read-only PATCH is blocked
    const patchReq = { headers: { authorization: `Bearer ${started.accessToken}` }, method: "PATCH", originalUrl: "/api/account/profile", ip: "127.0.0.1" } as never;
    await expect(authenticate(patchReq, {} as never, vi.fn())).rejects.toThrow(/read-only/i);

    // Admin route is blocked
    const adminReq = { headers: { authorization: `Bearer ${started.accessToken}` }, method: "GET", originalUrl: "/api/admin/audit", ip: "127.0.0.1" } as never;
    await expect(authenticate(adminReq, {} as never, vi.fn())).rejects.toThrow(/blocked while viewing as another user/i);

    // Refresh resolves active impersonation
    const resolved = await resolveActiveImpersonationForAdmin(started.impersonationToken, mockUsers.get("sa1") as never);
    expect(resolved?.user.id).toBe("stu1");

    // Exit ends impersonation & records audit
    await endImpersonationByToken(started.impersonationToken, "MANUAL_EXIT", META);
    expect(mockAuditEntries.some((e) => e.action === "impersonation.end")).toBe(true);
    const afterExit = await resolveActiveImpersonationForAdmin(started.impersonationToken, mockUsers.get("sa1") as never);
    expect(afterExit).toBeNull();

    // Interactive mode still blocks sensitive password change route
    const interactive = await startImpersonation(actorFor("sa1"), { targetUserId: "stu1", reason: "Interactive check", mode: "INTERACTIVE" }, META);
    const pwdReq = { headers: { authorization: `Bearer ${interactive.accessToken}` }, method: "POST", originalUrl: "/api/auth/change-password", ip: "127.0.0.1" } as never;
    await expect(authenticate(pwdReq, {} as never, vi.fn())).rejects.toThrow(/blocked while viewing as another user/i);

    // Ensure signAccessToken for normal admin still works
    expect(signAccessToken("sa1", 1)).toBeTruthy();
  });
});
