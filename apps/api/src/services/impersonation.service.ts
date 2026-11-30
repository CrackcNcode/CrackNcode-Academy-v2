/**
 * Secure "View as User" / Impersonation service.
 *
 * - Requires SUPER_ADMIN or explicit `users.impersonate` permission.
 * - Never exposes or mutates the target user's password or token_version.
 * - Never allows impersonating a SUPER_ADMIN, a BANNED/DEACTIVATED user, or nesting impersonation.
 * - Issues a short-lived (30m) impersonation session and scoped access token while keeping
 *   the admin's refresh session intact so exiting immediately restores the admin session.
 */
import type { AuthResult, ImpersonationInfo, ImpersonationMode, ImpersonationSessionRow } from "@open-lms/types";
import { isSuperAdmin, requireArea, requirePermission, type Actor, type RequestMeta } from "../core/context";
import { withTransaction } from "../core/effects";
import { badRequest, forbidden, notFound } from "../core/errors";
import { newId } from "../core/ids";
import { toMe } from "../presenters/user.presenter";
import { impersonationRepo } from "../repositories/impersonation.repository";
import { rbacRepo } from "../repositories/rbac.repository";
import { userRepo, type UserRow } from "../repositories/user.repository";
import { randomToken, sha256, signAccessToken } from "../security/tokens";
import { audit } from "./audit.service";

const IMPERSONATION_TTL_MS = 30 * 60_000; // 30 minutes
const IMPERSONATION_ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes

export interface StartedImpersonation extends AuthResult {
  impersonationToken: string;
  impersonationExpiresAt: Date;
}

export function buildImpersonationInfo(
  session: { id: string; mode: string; reason: string; expires_at: Date },
  admin: Pick<UserRow, "id" | "username" | "display_name">,
  target: Pick<UserRow, "id" | "username" | "display_name" | "email">,
): ImpersonationInfo {
  return {
    active: true,
    sessionId: session.id,
    mode: session.mode === "INTERACTIVE" ? "INTERACTIVE" : "READ_ONLY",
    reason: session.reason,
    expiresAt: session.expires_at.toISOString(),
    adminUser: {
      id: admin.id,
      username: admin.username,
      displayName: admin.display_name,
    },
    targetUser: {
      id: target.id,
      username: target.username,
      displayName: target.display_name,
      email: target.email,
    },
  };
}

export async function startImpersonation(
  actor: Actor | null | undefined,
  input: { targetUserId: string; reason: string; mode?: ImpersonationMode },
  meta: RequestMeta,
): Promise<StartedImpersonation> {
  if (actor?.impersonation) {
    throw forbidden("Cannot start impersonation while already viewing as another user", "IMPERSONATION_NESTED_FORBIDDEN");
  }
  const adminActor = requirePermission(actor, "users.impersonate");
  const reason = input.reason.trim();
  if (reason.length < 3) {
    throw badRequest("Please provide a brief reason for viewing as this user", "IMPERSONATION_REASON_REQUIRED");
  }

  if (input.targetUserId === adminActor.id) {
    throw badRequest("You cannot impersonate your own account", "IMPERSONATION_SELF_FORBIDDEN");
  }

  const [adminRow, targetRow] = await Promise.all([userRepo.findById(adminActor.id), userRepo.findById(input.targetUserId)]);
  if (!adminRow || adminRow.status !== "ACTIVE") {
    throw forbidden("Your admin account must be active", "ACCOUNT_RESTRICTED");
  }
  if (!targetRow) {
    throw notFound("Target user not found", "USER_NOT_FOUND");
  }
  if (targetRow.status === "BANNED" || targetRow.status === "DEACTIVATED") {
    throw badRequest(`Cannot view as a ${targetRow.status.toLowerCase()} account`, "IMPERSONATION_TARGET_UNAVAILABLE");
  }

  const targetAccess = await rbacRepo.loadActorAccess(targetRow.id);
  const targetIsSuperAdmin = targetRow.role === "SUPER_ADMIN" || targetAccess.isSuperAdmin;
  if (targetIsSuperAdmin && !isSuperAdmin(adminActor)) {
    throw forbidden("You cannot impersonate a Super Admin account", "IMPERSONATE_FORBIDDEN_TARGET");
  }
  if (targetIsSuperAdmin) {
    throw forbidden("Super Admin accounts cannot be impersonated", "IMPERSONATE_FORBIDDEN_TARGET");
  }

  const mode: ImpersonationMode = input.mode === "INTERACTIVE" ? "INTERACTIVE" : "READ_ONLY";
  const impersonationToken = randomToken(32);
  const sessionId = newId();
  const expiresAt = new Date(Date.now() + IMPERSONATION_TTL_MS);

  await withTransaction(async (trx) => {
    await impersonationRepo.endActiveForAdmin(adminRow.id, "REPLACED", trx);
    await impersonationRepo.insert(
      {
        id: sessionId,
        admin_user_id: adminRow.id,
        target_user_id: targetRow.id,
        reason,
        mode,
        token_hash: sha256(impersonationToken),
        ip: meta.ip,
        user_agent: meta.userAgent?.slice(0, 300) ?? null,
        expires_at: expiresAt,
      },
      trx,
    );
    await audit(
      {
        actorId: adminRow.id,
        action: "impersonation.start",
        module: "impersonation",
        entityType: "impersonation_session",
        entityId: sessionId,
        ip: meta.ip,
        data: {
          adminUserId: adminRow.id,
          targetUserId: targetRow.id,
          targetUsername: targetRow.username,
          mode,
          reason,
        },
      },
      trx,
    );
  });

  const targetMe = await toMe(targetRow);
  const accessToken = signAccessToken(
    targetRow.id,
    targetRow.token_version,
    { sessionId, adminId: adminRow.id, mode },
    IMPERSONATION_ACCESS_TTL_SECONDS,
  );

  return {
    accessToken,
    expiresIn: IMPERSONATION_ACCESS_TTL_SECONDS,
    user: targetMe,
    impersonation: buildImpersonationInfo({ id: sessionId, mode, reason, expires_at: expiresAt }, adminRow, targetRow),
    impersonationToken,
    impersonationExpiresAt: expiresAt,
  };
}

export async function endImpersonationByToken(token: string | undefined, reason: string, meta: RequestMeta): Promise<void> {
  if (!token) return;
  const row = await impersonationRepo.findActiveByTokenHash(sha256(token));
  if (!row) return;
  await withTransaction(async (trx) => {
    await impersonationRepo.endSession(row.id, reason, trx);
    await audit(
      {
        actorId: row.admin_user_id,
        action: "impersonation.end",
        module: "impersonation",
        entityType: "impersonation_session",
        entityId: row.id,
        ip: meta.ip,
        data: {
          adminUserId: row.admin_user_id,
          targetUserId: row.target_user_id,
          endedReason: reason,
        },
      },
      trx,
    );
  });
}

export async function listImpersonationHistory(actor: Actor | null | undefined, limit = 50): Promise<ImpersonationSessionRow[]> {
  requireArea(actor, "audit");
  const rows = await impersonationRepo.listRecent(Math.min(Math.max(limit, 1), 100));
  return rows.map((r) => ({
    id: r.id,
    adminUserId: r.admin_user_id,
    adminDisplayName: r.admin_display_name,
    adminUsername: r.admin_username,
    targetUserId: r.target_user_id,
    targetDisplayName: r.target_display_name,
    targetUsername: r.target_username,
    targetEmail: r.target_email,
    reason: r.reason,
    mode: r.mode === "INTERACTIVE" ? "INTERACTIVE" : "READ_ONLY",
    ip: r.ip,
    createdAt: r.created_at.toISOString(),
    expiresAt: r.expires_at.toISOString(),
    endedAt: r.ended_at ? r.ended_at.toISOString() : null,
    endedReason: r.ended_reason,
  }));
}

/** Resolve an active impersonation cookie during /api/auth/refresh. Returns null if invalid/expired. */
export async function resolveActiveImpersonationForAdmin(
  impersonationToken: string | undefined,
  adminUser: UserRow,
): Promise<{
  session: NonNullable<Awaited<ReturnType<typeof impersonationRepo.findActiveByTokenHash>>>;
  targetUser: UserRow;
  accessToken: string;
  expiresIn: number;
  user: Awaited<ReturnType<typeof toMe>>;
  impersonation: ImpersonationInfo;
} | null> {
  if (!impersonationToken) return null;
  const session = await impersonationRepo.findActiveByTokenHash(sha256(impersonationToken));
  if (!session || session.admin_user_id !== adminUser.id) return null;

  const targetUser = await userRepo.findById(session.target_user_id);
  if (!targetUser || targetUser.status === "BANNED" || targetUser.status === "DEACTIVATED") {
    await impersonationRepo.endSession(session.id, "TARGET_UNAVAILABLE");
    return null;
  }

  const mode: ImpersonationMode = session.mode === "INTERACTIVE" ? "INTERACTIVE" : "READ_ONLY";
  const remainingSeconds = Math.max(60, Math.min(IMPERSONATION_ACCESS_TTL_SECONDS, Math.floor((session.expires_at.getTime() - Date.now()) / 1000)));
  const accessToken = signAccessToken(
    targetUser.id,
    targetUser.token_version,
    { sessionId: session.id, adminId: adminUser.id, mode },
    remainingSeconds,
  );

  return {
    session,
    targetUser,
    accessToken,
    expiresIn: remainingSeconds,
    user: await toMe(targetUser),
    impersonation: buildImpersonationInfo(session, adminUser, targetUser),
  };
}
