/**
 * Authentication. The bearer access token is verified, then the user is reloaded so a
 * suspension, ban or "sign out everywhere" takes effect on the very next request, not
 * when the token expires.
 */
import type { NextFunction, Request, Response } from "express";
import type { Actor } from "../core/context";
import { forbidden, unauthenticated } from "../core/errors";
import { impersonationRepo } from "../repositories/impersonation.repository";
import { rbacRepo } from "../repositories/rbac.repository";
import { userRepo } from "../repositories/user.repository";
import { verifyAccessToken } from "../security/tokens";
import { audit } from "../services/audit.service";

export type AuthFailure = "MISSING" | "INVALID" | "BANNED" | "DEACTIVATED";

const SENSITIVE_IMPERSONATION_PREFIXES = [
  "/api/admin",
  "/api/checkout",
  "/api/payments",
  "/api/billing/subscription/cancel",
  "/api/billing/subscription/resume",
  "/api/users/me",
  "/api/auth/change-password",
  "/api/auth/totp",
  "/api/auth/logout-all",
];

function isSensitiveImpersonationPath(url: string): boolean {
  const path = url.split("?")[0] ?? url;
  return SENSITIVE_IMPERSONATION_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/** Resolve an access token to an Actor. Shared by HTTP middleware and the socket gateway. */
export async function actorFromToken(token: string | null | undefined): Promise<{ actor: Actor } | { failure: AuthFailure }> {
  if (!token) return { failure: "MISSING" };
  const claims = verifyAccessToken(token);
  if (!claims) return { failure: "INVALID" };

  let impersonation: Actor["impersonation"];
  if (claims.imp) {
    const imp = await impersonationRepo.findActiveById(claims.imp);
    if (!imp || imp.target_user_id !== claims.sub || imp.admin_user_id !== claims.adm) {
      return { failure: "INVALID" };
    }
    const adminUser = await userRepo.findAuthById(imp.admin_user_id);
    if (!adminUser || adminUser.status !== "ACTIVE") {
      return { failure: "INVALID" };
    }
    impersonation = {
      sessionId: imp.id,
      adminId: imp.admin_user_id,
      mode: imp.mode === "INTERACTIVE" ? "INTERACTIVE" : "READ_ONLY",
    };
  }

  const user = await userRepo.findAuthById(claims.sub);
  if (!user || user.token_version !== claims.ver) return { failure: "INVALID" };
  if (user.status === "BANNED") return { failure: "BANNED" };
  if (user.status === "DEACTIVATED") return { failure: "DEACTIVATED" };
  // A timed suspension that has run out is lifted lazily here and by the sweep job.
  const status = user.status === "SUSPENDED" && user.suspended_until && user.suspended_until <= new Date() ? "ACTIVE" : user.status;
  const access = await rbacRepo.loadActorAccess(user.id);
  const isSuperAdmin = user.role === "SUPER_ADMIN" || access.isSuperAdmin;
  return {
    actor: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      role: isSuperAdmin ? "SUPER_ADMIN" : user.role,
      status,
      roles: access.roles,
      permissionKeys: new Set(access.permissionKeys),
      isSuperAdmin,
      ...(impersonation ? { impersonation } : {}),
    },
  };
}

function bearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const result = await actorFromToken(bearer(req));
  if ("failure" in result) {
    if (result.failure === "BANNED") throw forbidden("This account has been banned", "ACCOUNT_BANNED");
    if (result.failure === "DEACTIVATED") throw forbidden("This account is deactivated", "ACCOUNT_DEACTIVATED");
    throw unauthenticated(result.failure === "MISSING" ? "Sign in to continue" : "Session expired", result.failure === "MISSING" ? "UNAUTHENTICATED" : "TOKEN_INVALID");
  }

  const actor = result.actor;
  if (actor.impersonation) {
    const path = (req.originalUrl ?? req.url).split("?")[0] ?? "";
    const isAuthLifecycle = path === "/api/auth/impersonation/exit" || path === "/api/auth/refresh" || path === "/api/auth/logout";

    if (!isAuthLifecycle && isSensitiveImpersonationPath(path)) {
      throw forbidden("This sensitive action is blocked while viewing as another user", "IMPERSONATION_RESTRICTED");
    }

    const isMutation = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
    if (isMutation && !isAuthLifecycle) {
      if (actor.impersonation.mode === "READ_ONLY") {
        throw forbidden("Viewing as user in read-only mode. Actions are disabled.", "IMPERSONATION_READ_ONLY");
      }
      // Record interactive actions performed during impersonation in the audit log.
      void audit({
        actorId: actor.impersonation.adminId,
        action: "impersonation.action",
        module: "impersonation",
        entityType: "impersonation_session",
        entityId: actor.impersonation.sessionId,
        ip: req.ip ?? null,
        data: {
          method: req.method,
          path,
          targetUserId: actor.id,
        },
      }).catch(() => undefined);
    }
  }

  req.actor = actor;
  next();
}

/** Attach the actor when a valid token is present; public otherwise. A bad token is ignored, not rejected. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = bearer(req);
  if (token) {
    const result = await actorFromToken(token);
    req.actor = "actor" in result ? result.actor : null;
  } else {
    req.actor = null;
  }
  next();
}
