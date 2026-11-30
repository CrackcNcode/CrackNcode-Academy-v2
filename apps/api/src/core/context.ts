/**
 * Who is asking. Services take an `Actor` (or a nullable one for public reads) instead
 * of an Express request, so they are callable from routes, jobs and tests alike.
 */
import type { AdminArea, ImpersonationMode, RoleBadge, UserRole, UserStatus } from "@open-lms/types";
import { canOpenAreaForSubject, hasPermission } from "../domain/admin-permissions";
import { forbidden, unauthenticated } from "./errors";

export interface Actor {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  /** Dynamic RBAC roles & permissions loaded from user_roles -> role_permissions -> permissions. */
  roles?: RoleBadge[];
  permissionKeys?: Set<string>;
  isSuperAdmin?: boolean;
  /** Present when this actor is an impersonated session started by an authorized admin. */
  impersonation?: {
    sessionId: string;
    adminId: string;
    mode: ImpersonationMode;
  };
}

export interface RequestMeta {
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}

export function isSuperAdmin(actor: Actor | null | undefined): boolean {
  return !!actor && (actor.role === "SUPER_ADMIN" || actor.isSuperAdmin === true);
}

/** Platform staff (not instructors): support, finance, admins, super admins, or users with operational permissions. */
export function isStaff(actor: Actor | null | undefined): boolean {
  return (
    !!actor &&
    (isSuperAdmin(actor) ||
      actor.role === "ADMIN" ||
      actor.role === "SUPPORT" ||
      actor.role === "FINANCE" ||
      (!!actor.permissionKeys && actor.permissionKeys.size > 0 && actor.role !== "INSTRUCTOR"))
  );
}

export function isAdmin(actor: Actor | null | undefined): boolean {
  return !!actor && (isSuperAdmin(actor) || actor.role === "ADMIN");
}

export function requireActor(actor: Actor | null | undefined): Actor {
  if (!actor) throw unauthenticated();
  return actor;
}

/** Writes need an ACTIVE account: suspended users can read but not post, review or submit. */
export function requireActive(actor: Actor | null | undefined): Actor {
  const a = requireActor(actor);
  if (a.status !== "ACTIVE") throw forbidden("Your account is restricted", "ACCOUNT_RESTRICTED");
  return a;
}

export function requireSuperAdmin(actor: Actor | null | undefined): Actor {
  const a = requireActor(actor);
  if (!isSuperAdmin(a)) throw forbidden("Only Super Admin may perform this action", "SUPER_ADMIN_REQUIRED");
  return requireActive(a);
}

export function requireStaff(actor: Actor | null | undefined): Actor {
  const a = requireActor(actor);
  if (!isStaff(a)) throw forbidden();
  return a;
}

export function requireAdmin(actor: Actor | null | undefined): Actor {
  const a = requireActor(actor);
  if (!isAdmin(a)) throw forbidden();
  return a;
}

/** Deny-by-default granular permission check; SUPER_ADMIN passes automatically. */
export function requirePermission(actor: Actor | null | undefined, ...keys: string[]): Actor {
  const a = requireActor(actor);
  if (!isSuperAdmin(a) && !keys.some((k) => hasPermission(a, k))) {
    throw forbidden("You do not have permission for this action", "FORBIDDEN_PERMISSION");
  }
  return requireActive(a);
}

/** The actor's role or dynamic permissions may open this /admin area, and the account is ACTIVE. */
export function requireArea(actor: Actor | null | undefined, area: AdminArea): Actor {
  const a = requireActor(actor);
  if (!canOpenAreaForSubject(a, area)) throw forbidden("You do not have access to this area", "FORBIDDEN_AREA");
  return requireActive(a);
}
