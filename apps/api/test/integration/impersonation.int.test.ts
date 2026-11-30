import request from "supertest";
import { describe, expect, test } from "vitest";
import { newId } from "../../src/core/ids";
import { db } from "../../src/db/kysely";
import { hashPassword } from "../../src/security/passwords";
import { signAccessToken } from "../../src/security/tokens";
import { app, as, createUser, PASSWORD, type TestUser } from "./harness";

async function createSuperAdmin(prefix = "sa"): Promise<TestUser> {
  const username = `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.slice(0, 38);
  const email = `${username}@example.test`;
  const row = await db
    .insertInto("users")
    .values({
      id: newId(),
      email,
      username,
      display_name: `Super ${username}`,
      password_hash: await hashPassword(PASSWORD),
      role: "SUPER_ADMIN",
      status: "ACTIVE",
      email_verified_at: new Date(),
    })
    .returning(["id", "email", "username", "display_name", "token_version"])
    .executeTakeFirstOrThrow();
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    displayName: row.display_name,
    token: signAccessToken(row.id, row.token_version),
  };
}

describe("secure user impersonation (View as User)", () => {
  test("authorization: only SUPER_ADMIN (or users.impersonate) can start; blocks SUPER_ADMIN/self/banned targets", async () => {
    const superAdmin = await createSuperAdmin("sa1");
    const anotherSuper = await createSuperAdmin("sa2");
    const normalAdmin = await createUser({ role: "ADMIN" });
    const learner = await createUser({ role: "LEARNER" });
    const suspended = await createUser({ role: "LEARNER", status: "SUSPENDED" });
    const banned = await createUser({ role: "LEARNER", status: "BANNED" });

    // Unauthorized roles
    for (const caller of [learner, normalAdmin]) {
      const res = await as(caller)
        .post("/api/admin/impersonate/start")
        .send({ targetUserId: learner.id, reason: "Testing auth" });
      expect(res.status).toBe(403);
    }

    // Cannot impersonate another SUPER_ADMIN
    const superTarget = await as(superAdmin)
      .post("/api/admin/impersonate/start")
      .send({ targetUserId: anotherSuper.id, reason: "Checking super admin block" });
    expect(superTarget.status).toBe(403);
    expect((superTarget.body as { code: string }).code).toBe("IMPERSONATE_FORBIDDEN_TARGET");

    // Cannot impersonate self
    const selfTarget = await as(superAdmin)
      .post("/api/admin/impersonate/start")
      .send({ targetUserId: superAdmin.id, reason: "Self check" });
    expect(selfTarget.status).toBe(400);

    // Cannot impersonate BANNED user
    const bannedTarget = await as(superAdmin)
      .post("/api/admin/impersonate/start")
      .send({ targetUserId: banned.id, reason: "Banned check" });
    expect(bannedTarget.status).toBe(400);

    // Can impersonate SUSPENDED learner (Read-Only preview)
    const suspTarget = await as(superAdmin)
      .post("/api/admin/impersonate/start")
      .send({ targetUserId: suspended.id, reason: "Inspecting suspended student view", mode: "READ_ONLY" });
    expect(suspTarget.status).toBe(200);
    expect((suspTarget.body as { user: { id: string } }).user.id).toBe(suspended.id);

    // Can impersonate a normal ADMIN account
    const adminTarget = await as(superAdmin)
      .post("/api/admin/impersonate/start")
      .send({ targetUserId: normalAdmin.id, reason: "Inspecting admin user view" });
    expect(adminTarget.status).toBe(200);
    expect((adminTarget.body as { user: { id: string } }).user.id).toBe(normalAdmin.id);
  });

  test("session switching, read-only & sensitive-route protection, exit restoration, and audit history", async () => {
    const superAdmin = await createSuperAdmin("sa3");
    const student = await createUser({ role: "LEARNER", displayName: "Student Preview" });

    // Sign in as Super Admin with cookie jar so refresh & impersonation cookies are tracked
    const client = request.agent(app);
    const loginRes = await client.post("/api/auth/login").send({ login: superAdmin.email, password: PASSWORD });
    expect(loginRes.status).toBe(200);
    const adminToken = (loginRes.body as { accessToken: string }).accessToken;

    // Start Read-Only impersonation
    const startRes = await client
      .post("/api/admin/impersonate/start")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ targetUserId: student.id, reason: "Checking student dashboard", mode: "READ_ONLY" });
    expect(startRes.status).toBe(200);
    const started = startRes.body as { accessToken: string; user: { id: string; displayName: string }; impersonation: { sessionId: string; mode: string } };
    expect(started.user.id).toBe(student.id);
    expect(started.impersonation.mode).toBe("READ_ONLY");

    // Student reads succeed with student's identity
    const meRes = await client.get("/api/auth/me").set("Authorization", `Bearer ${started.accessToken}`);
    expect(meRes.status).toBe(200);
    expect((meRes.body as { id: string }).id).toBe(student.id);

    // Read-only blocks student mutations
    const mutateRes = await client
      .patch("/api/account/profile")
      .set("Authorization", `Bearer ${started.accessToken}`)
      .send({ displayName: "Hacked Name" });
    expect(mutateRes.status).toBe(403);
    expect((mutateRes.body as { code: string }).code).toBe("IMPERSONATION_READ_ONLY");

    // Admin routes are blocked during impersonation
    const adminRes = await client.get("/api/admin/audit").set("Authorization", `Bearer ${started.accessToken}`);
    expect(adminRes.status).toBe(403);
    expect((adminRes.body as { code: string }).code).toBe("IMPERSONATION_RESTRICTED");

    // Sensitive routes (password change) are blocked even in INTERACTIVE mode
    const interactiveRes = await client
      .post("/api/admin/impersonate/start")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ targetUserId: student.id, reason: "Testing interactive restrictions", mode: "INTERACTIVE" });
    expect(interactiveRes.status).toBe(200);
    const interactiveToken = (interactiveRes.body as { accessToken: string }).accessToken;

    const pwdRes = await client
      .post("/api/auth/change-password")
      .set("Authorization", `Bearer ${interactiveToken}`)
      .send({ currentPassword: "x", newPassword: "NewPassword123!" });
    expect(pwdRes.status).toBe(403);
    expect((pwdRes.body as { code: string }).code).toBe("IMPERSONATION_RESTRICTED");

    // Exit impersonation restores Super Admin session
    const exitRes = await client.post("/api/auth/impersonation/exit").set("Authorization", `Bearer ${interactiveToken}`);
    expect(exitRes.status).toBe(200);
    const restored = exitRes.body as { accessToken: string; user: { id: string }; impersonation: null };
    expect(restored.user.id).toBe(superAdmin.id);
    expect(restored.impersonation).toBeNull();

    // Impersonation history & audit log recorded
    const historyRes = await client.get("/api/admin/impersonation-history").set("Authorization", `Bearer ${restored.accessToken}`);
    expect(historyRes.status).toBe(200);
    const history = historyRes.body as { adminUserId: string; targetUserId: string; reason: string; endedReason: string | null }[];
    expect(history.some((h) => h.adminUserId === superAdmin.id && h.targetUserId === student.id && h.endedReason === "MANUAL_EXIT")).toBe(true);

    const audits = await db
      .selectFrom("audit_log")
      .select(["action", "actor_id"])
      .where("actor_id", "=", superAdmin.id)
      .where("module", "=", "impersonation")
      .execute();
    expect(audits.some((a) => a.action === "impersonation.start")).toBe(true);
    expect(audits.some((a) => a.action === "impersonation.end")).toBe(true);
  });
});
