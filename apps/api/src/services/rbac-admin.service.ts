/**
 * Dynamic RBAC, Permissions Matrix, Permission History, and Protected User/Role Management.
 * Every operation enforces deny-by-default permissions and protects SUPER_ADMIN from
 * non-Super-Admin modification, self-demotion, or removing the last active Super Admin.
 */
import type { ManagedUserRow, PermissionDto, PermissionHistoryDto, RoleDto, RoleStatus, UserRole, UserStatus } from "@open-lms/types";
import { isSuperAdmin, requirePermission, requireSuperAdmin, type Actor, type RequestMeta } from "../core/context";
import { withTransaction } from "../core/effects";
import { badRequest, conflict, forbidden, notFound } from "../core/errors";
import { newId } from "../core/ids";
import { db, type Executor } from "../db/kysely";
import { loadSummaries } from "../presenters/user.presenter";
import { rbacRepo } from "../repositories/rbac.repository";
import { userRepo } from "../repositories/user.repository";
import { hashPassword } from "../security/passwords";
import { anonymiseUser } from "./account.service";
import { audit } from "./audit.service";

function slugifyRole(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || "custom_role";
}

function legacyRoleFromBadges(roleSlugs: readonly string[]): UserRole {
  if (roleSlugs.includes("super_admin")) return "SUPER_ADMIN";
  if (roleSlugs.includes("admin")) return "ADMIN";
  if (roleSlugs.includes("finance_manager")) return "FINANCE";
  if (roleSlugs.includes("customer_support")) return "SUPPORT";
  if (roleSlugs.includes("instructor")) return "INSTRUCTOR";
  return "LEARNER";
}

async function presentRoles(rows: Awaited<ReturnType<typeof rbacRepo.listRoles>>, exec: Executor = db): Promise<RoleDto[]> {
  if (!rows.length) return [];
  const [permMap, userCounts, creators] = await Promise.all([
    rbacRepo.rolePermissionKeys(rows.map((r) => r.id), exec),
    rbacRepo.roleUserCounts(exec),
    loadSummaries(rows.map((r) => r.created_by), exec),
  ]);
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    color: r.color,
    departmentId: r.department_id,
    departmentName: r.department_name ?? null,
    isSystem: r.is_system,
    status: r.status as RoleStatus,
    createdBy: r.created_by ? (creators.get(r.created_by) ?? null) : null,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
    permissionKeys: (permMap.get(r.id) ?? []).sort(),
    userCount: userCounts.get(r.id) ?? 0,
  }));
}

// ─── Roles ──────────────────────────────────────────────────────────────────

export async function listRoles(actor: Actor, status?: RoleStatus): Promise<RoleDto[]> {
  requirePermission(actor, "roles.view", "roles.manage", "users.assign");
  return presentRoles(await rbacRepo.listRoles(status));
}

export async function createRole(
  actor: Actor,
  input: { name: string; description?: string | null; color?: string; departmentId?: string | null; permissionKeys?: string[] },
  meta: RequestMeta,
): Promise<RoleDto> {
  requirePermission(actor, "roles.create", "roles.manage");
  const slug = slugifyRole(input.name);
  if (slug === "super_admin") throw forbidden("Super Admin is a protected system role", "SYSTEM_ROLE_PROTECTED");

  const id = `role_${newId()}`;
  await withTransaction(async (trx) => {
    const existing = await trx
      .selectFrom("roles")
      .select("id")
      .where((eb) => eb.or([eb("slug", "=", slug), eb("name", "=", input.name.trim())]))
      .executeTakeFirst();
    if (existing) throw conflict("A role with that name or slug already exists", "ROLE_EXISTS");

    await trx
      .insertInto("roles")
      .values({
        id,
        slug,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        color: input.color ?? "#6366f1",
        department_id: input.departmentId ?? null,
        is_system: false,
        status: "ACTIVE",
        created_by: actor.id,
      })
      .execute();

    const keys = [...new Set(input.permissionKeys ?? [])];
    if (keys.length) {
      if (!isSuperAdmin(actor) && keys.some((k) => k === "permissions.manage" || k === "permissions.edit" || k === "roles.delete")) {
        throw forbidden("Only Super Admin may grant permission-management rights", "SUPER_ADMIN_REQUIRED");
      }
      const perms = await trx.selectFrom("permissions").select(["id", "key"]).where("key", "in", keys).execute();
      if (perms.length) {
        await trx
          .insertInto("role_permissions")
          .values(perms.map((p) => ({ role_id: id, permission_id: p.id, granted_by: actor.id })))
          .execute();
        await trx
          .insertInto("permission_history")
          .values({ id: newId(), role_id: id, actor_id: actor.id, added_keys: perms.map((p) => p.key), removed_keys: [], note: "Initial permissions" })
          .execute();
      }
    }

    await audit({
      actorId: actor.id,
      action: "role.create",
      module: "roles",
      entityType: "role",
      entityId: id,
      ip: meta.ip,
      newValue: { name: input.name.trim(), slug, permissionKeys: keys },
    }, trx);
  });

  const [dto] = await presentRoles([await rbacRepo.findRoleById(id)].filter((x): x is NonNullable<typeof x> => !!x));
  if (!dto) throw notFound("Role not found");
  return dto;
}

export async function updateRole(
  actor: Actor,
  roleId: string,
  input: { name?: string; description?: string | null; color?: string; departmentId?: string | null; status?: RoleStatus },
  meta: RequestMeta,
): Promise<RoleDto> {
  requirePermission(actor, "roles.edit", "roles.manage");
  await withTransaction(async (trx) => {
    const role = await trx.selectFrom("roles").selectAll().where("id", "=", roleId).forUpdate().executeTakeFirst();
    if (!role) throw notFound("Role not found", "ROLE_NOT_FOUND");
    if (role.slug === "super_admin") {
      if (!isSuperAdmin(actor)) throw forbidden("Only Super Admin may edit Super Admin metadata", "SUPER_ADMIN_REQUIRED");
      if (input.status === "INACTIVE") throw forbidden("Super Admin cannot be deactivated", "SYSTEM_ROLE_PROTECTED");
    }
    if (role.is_system && input.name && input.name.trim() !== role.name && !isSuperAdmin(actor)) {
      throw forbidden("System role names can only be changed by Super Admin", "SYSTEM_ROLE_PROTECTED");
    }

    await trx
      .updateTable("roles")
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.departmentId !== undefined ? { department_id: input.departmentId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        updated_at: new Date(),
      })
      .where("id", "=", roleId)
      .execute();

    // Note: actorFromToken reloads roles & permissions live on every request,
    // so status/permission/role updates take effect immediately without logging users out.

    await audit({
      actorId: actor.id,
      action: "role.update",
      module: "roles",
      entityType: "role",
      entityId: roleId,
      ip: meta.ip,
      previousValue: { name: role.name, status: role.status, color: role.color, departmentId: role.department_id },
      newValue: input,
    }, trx);
  });

  const row = await rbacRepo.findRoleById(roleId);
  if (!row) throw notFound("Role not found");
  return (await presentRoles([row]))[0]!;
}

export async function duplicateRole(actor: Actor, roleId: string, input: { name?: string }, meta: RequestMeta): Promise<RoleDto> {
  requirePermission(actor, "roles.create", "roles.manage");
  const source = await rbacRepo.findRoleById(roleId);
  if (!source) throw notFound("Role not found", "ROLE_NOT_FOUND");
  const perms = (await rbacRepo.rolePermissionKeys([roleId])).get(roleId) ?? [];
  const filteredPerms = isSuperAdmin(actor) ? perms : perms.filter((k) => k !== "permissions.manage" && k !== "permissions.edit" && k !== "roles.delete");
  const newName = input.name?.trim() || `${source.name} Copy`;
  return createRole(
    actor,
    { name: newName, description: source.description, color: source.color, departmentId: source.department_id, permissionKeys: filteredPerms },
    meta,
  );
}

export async function deleteRole(actor: Actor, roleId: string, meta: RequestMeta): Promise<void> {
  requirePermission(actor, "roles.delete", "roles.manage");
  await withTransaction(async (trx) => {
    const role = await trx.selectFrom("roles").selectAll().where("id", "=", roleId).forUpdate().executeTakeFirst();
    if (!role) throw notFound("Role not found", "ROLE_NOT_FOUND");
    if (role.is_system) throw forbidden("System roles cannot be deleted", "SYSTEM_ROLE_PROTECTED");
    const affectedUsers = await rbacRepo.userIdsWithRole(roleId, trx);
    if (affectedUsers.length > 0) {
      throw conflict(`Cannot delete role while ${affectedUsers.length} user(s) are assigned to it`, "ROLE_IN_USE");
    }
    await trx.deleteFrom("roles").where("id", "=", roleId).execute();
    await audit({
      actorId: actor.id,
      action: "role.delete",
      module: "roles",
      entityType: "role",
      entityId: roleId,
      ip: meta.ip,
      previousValue: { name: role.name, slug: role.slug },
    }, trx);
  });
}

// ─── Permissions Matrix ─────────────────────────────────────────────────────

export async function listPermissions(actor: Actor): Promise<PermissionDto[]> {
  requirePermission(actor, "permissions.view", "permissions.edit", "permissions.manage", "roles.view", "roles.manage");
  const rows = await rbacRepo.listPermissions();
  return rows.map((p) => ({ id: p.id, key: p.key, module: p.module, action: p.action, description: p.description }));
}

export async function createPermission(
  actor: Actor,
  input: { module: string; action: string; description?: string },
  meta: RequestMeta,
): Promise<PermissionDto> {
  requireSuperAdmin(actor);
  const mod = input.module.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_");
  const act = input.action.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_");
  const key = `${mod}.${act}`;
  const id = `perm_${newId()}`;
  const row = await withTransaction(async (trx) => {
    const existing = await trx.selectFrom("permissions").select("id").where("key", "=", key).executeTakeFirst();
    if (existing) throw conflict(`Permission "${key}" already exists`, "PERMISSION_EXISTS");
    const inserted = await trx
      .insertInto("permissions")
      .values({ id, key, module: mod, action: act, description: input.description?.trim() || null })
      .returningAll()
      .executeTakeFirstOrThrow();
    await trx
      .insertInto("role_permissions")
      .values({ role_id: "role_super_admin", permission_id: id, granted_by: actor.id })
      .onConflict((oc) => oc.columns(["role_id", "permission_id"]).doNothing())
      .execute();
    await audit({ actorId: actor.id, action: "permission.create", module: "permissions", entityType: "permission", entityId: id, ip: meta.ip, newValue: { key } }, trx);
    return inserted;
  });
  return { id: row.id, key: row.key, module: row.module, action: row.action, description: row.description };
}

export async function updateRolePermissions(
  actor: Actor,
  roleId: string,
  input: { permissionKeys: string[]; note?: string },
  meta: RequestMeta,
): Promise<RoleDto> {
  requirePermission(actor, "permissions.edit", "permissions.manage");
  await withTransaction(async (trx) => {
    const role = await trx.selectFrom("roles").selectAll().where("id", "=", roleId).forUpdate().executeTakeFirst();
    if (!role) throw notFound("Role not found", "ROLE_NOT_FOUND");
    if (role.slug === "super_admin") {
      throw forbidden("Super Admin automatically owns every permission and cannot be restricted", "SYSTEM_ROLE_PROTECTED");
    }

    const wanted = [...new Set(input.permissionKeys)];
    if (!isSuperAdmin(actor) && wanted.some((k) => k === "permissions.manage" || k === "permissions.edit" || k === "roles.delete")) {
      throw forbidden("Only Super Admin may assign permission-management rights", "SUPER_ADMIN_REQUIRED");
    }

    const beforeKeys = (await rbacRepo.rolePermissionKeys([roleId], trx)).get(roleId) ?? [];
    const beforeSet = new Set(beforeKeys);
    const wantedSet = new Set(wanted);

    const permRows = wanted.length ? await trx.selectFrom("permissions").select(["id", "key"]).where("key", "in", wanted).execute() : [];
    const validSet = new Set(permRows.map((p) => p.key));
    const added = [...validSet].filter((k) => !beforeSet.has(k)).sort();
    const removed = beforeKeys.filter((k) => !wantedSet.has(k)).sort();

    await trx.deleteFrom("role_permissions").where("role_id", "=", roleId).execute();
    if (permRows.length) {
      await trx
        .insertInto("role_permissions")
        .values(permRows.map((p) => ({ role_id: roleId, permission_id: p.id, granted_by: actor.id })))
        .execute();
    }

    if (added.length || removed.length) {
      await trx
        .insertInto("permission_history")
        .values({
          id: newId(),
          role_id: roleId,
          actor_id: actor.id,
          added_keys: added,
          removed_keys: removed,
          note: input.note?.trim() || null,
        })
        .execute();

      // actorFromToken reloads permissions live on every request; no session revocation needed.

      await audit({
        actorId: actor.id,
        action: "role.permissions_update",
        module: "permissions",
        entityType: "role",
        entityId: roleId,
        ip: meta.ip,
        previousValue: { permissionKeys: beforeKeys.sort() },
        newValue: { permissionKeys: [...validSet].sort() },
        data: { added, removed, note: input.note ?? null },
      }, trx);
    }
  });

  const row = await rbacRepo.findRoleById(roleId);
  if (!row) throw notFound("Role not found");
  return (await presentRoles([row]))[0]!;
}

export async function copyRolePermissions(actor: Actor, targetRoleId: string, sourceRoleId: string, meta: RequestMeta): Promise<RoleDto> {
  requirePermission(actor, "permissions.edit", "permissions.manage");
  const source = await rbacRepo.findRoleById(sourceRoleId);
  if (!source) throw notFound("Source role not found", "ROLE_NOT_FOUND");
  const keys = (await rbacRepo.rolePermissionKeys([sourceRoleId])).get(sourceRoleId) ?? [];
  return updateRolePermissions(actor, targetRoleId, { permissionKeys: keys, note: `Copied from ${source.name}` }, meta);
}

export async function rolePermissionHistory(actor: Actor, roleId: string): Promise<PermissionHistoryDto[]> {
  requirePermission(actor, "permissions.view", "permissions.edit", "permissions.manage", "roles.view");
  const rows = await rbacRepo.listPermissionHistory(roleId);
  const actors = await loadSummaries(rows.map((r) => r.actor_id));
  return rows.map((r) => ({
    id: r.id,
    roleId: r.role_id,
    actor: r.actor_id ? (actors.get(r.actor_id) ?? null) : null,
    addedKeys: r.added_keys,
    removedKeys: r.removed_keys,
    note: r.note,
    createdAt: r.created_at.toISOString(),
  }));
}

// ─── User Management & Multi-Role Assignment ────────────────────────────────

export async function listManagedUsers(
  actor: Actor,
  q: { q?: string; status?: UserStatus; roleId?: string; limit?: number },
): Promise<ManagedUserRow[]> {
  requirePermission(actor, "users.view", "users.manage", "users.assign");
  let query = db
    .selectFrom("users as u")
    .leftJoin("employees as e", "e.user_id", "u.id")
    .leftJoin("departments as d", "d.id", "e.department_id")
    .select([
      "u.id", "u.email", "u.username", "u.display_name", "u.headline", "u.role",
      "u.status", "u.totp_enabled", "u.email_verified_at", "u.avatar_upload_id",
      "u.last_seen_at", "u.created_at", "d.name as department_name",
    ])
    .orderBy("u.created_at", "desc")
    .limit(Math.min(100, q.limit ?? 50));

  if (q.status) query = query.where("u.status", "=", q.status);
  if (q.q?.trim()) {
    const term = `%${q.q.trim()}%`;
    query = query.where((eb) =>
      eb.or([eb("u.display_name", "ilike", term), eb("u.email", "ilike", term), eb("u.username", "ilike", term)]),
    );
  }
  if (q.roleId) {
    query = query.where("u.id", "in", db.selectFrom("user_roles").select("user_id").where("role_id", "=", q.roleId));
  }

  const rows = await query.execute();
  const [summaries, roleMap] = await Promise.all([
    loadSummaries(rows.map((r) => r.id)),
    rbacRepo.rolesForUsers(rows.map((r) => r.id)),
  ]);

  return rows.map((r) => {
    const s = summaries.get(r.id);
    return {
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      avatarUrl: s?.avatarUrl ?? null,
      headline: r.headline,
      role: r.role,
      email: String(r.email),
      status: r.status,
      totpEnabled: r.totp_enabled,
      emailVerified: !!r.email_verified_at,
      roles: roleMap.get(r.id) ?? [],
      departmentName: r.department_name ?? null,
      lastSeenAt: r.last_seen_at?.toISOString() ?? null,
      createdAt: r.created_at.toISOString(),
    };
  });
}

export async function createManagedUser(
  actor: Actor,
  input: {
    email: string;
    username: string;
    displayName: string;
    password: string;
    roleIds?: string[];
    departmentId?: string | null;
    jobTitle?: string | null;
    createEmployeeProfile?: boolean;
  },
  meta: RequestMeta,
): Promise<ManagedUserRow> {
  requirePermission(actor, "users.create", "users.manage");
  const roleIds = [...new Set(input.roleIds ?? [])];
  if (roleIds.includes("role_super_admin") && !isSuperAdmin(actor)) {
    throw forbidden("Only Super Admin may create a Super Admin account", "SUPER_ADMIN_REQUIRED");
  }

  const userId = newId();
  await withTransaction(async (trx) => {
    if (await userRepo.findByEmail(input.email.trim().toLowerCase(), trx)) throw conflict("Email already in use", "EMAIL_TAKEN");
    if (await userRepo.findByUsername(input.username.trim().toLowerCase(), trx)) throw conflict("Username already taken", "USERNAME_TAKEN");

    const roles = roleIds.length ? await trx.selectFrom("roles").select(["id", "slug", "status"]).where("id", "in", roleIds).execute() : [];
    if (roles.length !== roleIds.length) throw badRequest("One or more selected roles do not exist", "ROLE_NOT_FOUND");
    if (roles.some((r) => r.status !== "ACTIVE")) throw conflict("Inactive roles cannot be assigned", "ROLE_INACTIVE");
    const primaryRole = legacyRoleFromBadges(roles.map((r) => r.slug));

    await userRepo.insert(
      {
        id: userId,
        email: input.email.trim().toLowerCase(),
        username: input.username.trim().toLowerCase(),
        display_name: input.displayName.trim(),
        password_hash: await hashPassword(input.password),
        role: primaryRole,
        status: "ACTIVE",
        email_verified_at: new Date(),
      },
      trx,
    );

    if (roles.length) {
      await trx
        .insertInto("user_roles")
        .values(roles.map((r) => ({ user_id: userId, role_id: r.id, assigned_by: actor.id })))
        .execute();
    }

    if (input.createEmployeeProfile || input.departmentId || input.jobTitle) {
      await trx
        .insertInto("employees")
        .values({
          id: `emp_${newId()}`,
          user_id: userId,
          employee_code: `CNC-${userId.slice(-6).toUpperCase()}`,
          department_id: input.departmentId ?? null,
          job_title: input.jobTitle?.trim() || null,
          employment_status: "ACTIVE",
        })
        .execute();
    }

    await audit({
      actorId: actor.id,
      action: "user.create",
      module: "users",
      entityType: "user",
      entityId: userId,
      ip: meta.ip,
      newValue: { email: input.email, roleIds, primaryRole },
    }, trx);
  });

  const rows = await listManagedUsers(actor, { q: input.email, limit: 5 });
  const created = rows.find((u) => u.id === userId);
  if (!created) throw notFound("User not found");
  return created;
}

export async function setUserRoles(actor: Actor, userId: string, roleIds: string[], meta: RequestMeta): Promise<ManagedUserRow> {
  requirePermission(actor, "users.assign", "roles.manage");
  const wantedIds = [...new Set(roleIds)];

  await withTransaction(async (trx) => {
    const superAdmins = await trx
      .selectFrom("users")
      .select("id")
      .where("role", "=", "SUPER_ADMIN")
      .where("status", "=", "ACTIVE")
      .orderBy("id")
      .forUpdate()
      .execute();

    const target = await trx.selectFrom("users").select(["id", "role", "status"]).where("id", "=", userId).forUpdate().executeTakeFirst();
    if (!target) throw notFound("User not found", "USER_NOT_FOUND");

    const currentRoleRows = await trx
      .selectFrom("user_roles as ur")
      .innerJoin("roles as r", "r.id", "ur.role_id")
      .select(["r.id", "r.slug"])
      .where("ur.user_id", "=", userId)
      .execute();

    const targetIsSuper = target.role === "SUPER_ADMIN" || currentRoleRows.some((r) => r.slug === "super_admin");
    const wantedRoles = wantedIds.length
      ? await trx.selectFrom("roles").select(["id", "slug", "status"]).where("id", "in", wantedIds).execute()
      : [];
    if (wantedRoles.length !== wantedIds.length) throw badRequest("One or more selected roles do not exist", "ROLE_NOT_FOUND");
    if (wantedRoles.some((r) => r.status !== "ACTIVE")) throw conflict("Inactive roles cannot be assigned", "ROLE_INACTIVE");
    const wantsSuper = wantedRoles.some((r) => r.slug === "super_admin");

    if ((targetIsSuper || wantsSuper) && !isSuperAdmin(actor)) {
      throw forbidden("Only Super Admin may grant or revoke Super Admin privileges", "SUPER_ADMIN_REQUIRED");
    }
    if (targetIsSuper && !wantsSuper && !superAdmins.some((s) => s.id !== userId)) {
      throw conflict("The platform must keep at least one active Super Admin", "LAST_SUPER_ADMIN");
    }
    if (wantedRoles.length && (target.status === "BANNED" || target.status === "DEACTIVATED")) {
      throw conflict("Cannot assign operational roles to a banned or deactivated user", "USER_INACTIVE");
    }

    const nextPrimary = legacyRoleFromBadges(wantedRoles.map((r) => r.slug));
    await trx.deleteFrom("user_roles").where("user_id", "=", userId).execute();
    if (wantedRoles.length) {
      await trx
        .insertInto("user_roles")
        .values(wantedRoles.map((r) => ({ user_id: userId, role_id: r.id, assigned_by: actor.id })))
        .execute();
    }
    await trx.updateTable("users").set({ role: nextPrimary, updated_at: new Date() }).where("id", "=", userId).execute();

    // actorFromToken reloads user_roles live on every request; no session revocation needed.

    await audit({
      actorId: actor.id,
      action: "user.roles_update",
      module: "roles",
      entityType: "user",
      entityId: userId,
      ip: meta.ip,
      previousValue: { roleIds: currentRoleRows.map((r) => r.id), legacyRole: target.role },
      newValue: { roleIds: wantedIds, legacyRole: nextPrimary },
    }, trx);
  });

  const rows = await listManagedUsers(actor, { limit: 100 });
  const updated = rows.find((u) => u.id === userId);
  if (!updated) throw notFound("User not found");
  return updated;
}

export async function updateUserStatus(
  actor: Actor,
  userId: string,
  action: "SUSPEND" | "ACTIVATE" | "DELETE",
  meta: RequestMeta,
): Promise<void> {
  if (action === "DELETE") requirePermission(actor, "users.delete", "users.manage");
  else requirePermission(actor, "users.manage", "users.edit");

  if (userId === actor.id) throw forbidden("You cannot change your own account status here", "SELF_ACTION");

  await withTransaction(async (trx) => {
    const target = await trx.selectFrom("users").select(["id", "role", "status"]).where("id", "=", userId).forUpdate().executeTakeFirst();
    if (!target) throw notFound("User not found", "USER_NOT_FOUND");
    if (target.role === "SUPER_ADMIN" && !isSuperAdmin(actor)) {
      throw forbidden("Ordinary administrators cannot modify a Super Admin account", "TARGET_PROTECTED");
    }
    if (target.role === "SUPER_ADMIN") {
      const otherSuper = await trx
        .selectFrom("users")
        .select("id")
        .where("role", "=", "SUPER_ADMIN")
        .where("status", "=", "ACTIVE")
        .where("id", "!=", userId)
        .executeTakeFirst();
      if (!otherSuper && action !== "ACTIVATE") {
        throw conflict("Cannot suspend or delete the last active Super Admin", "LAST_SUPER_ADMIN");
      }
    }
    if (target.role === "ADMIN" && !isSuperAdmin(actor)) {
      throw forbidden("Only Super Admin may restrict another Admin account", "TARGET_PROTECTED");
    }

    if (action === "DELETE") {
      await anonymiseUser(userId, trx);
      await audit({
        actorId: actor.id,
        action: "user.delete",
        module: "users",
        entityType: "user",
        entityId: userId,
        ip: meta.ip,
        previousValue: { status: target.status, role: target.role },
      }, trx);
      return;
    }

    const nextStatus = action === "SUSPEND" ? "SUSPENDED" : "ACTIVE";
    await trx
      .updateTable("users")
      .set({ status: nextStatus, suspended_until: null, updated_at: new Date() })
      .where("id", "=", userId)
      .execute();

    if (nextStatus !== "ACTIVE") {
      // actorFromToken reloads user_roles live on every request; no session revocation needed.
    }

    await audit({
      actorId: actor.id,
      action: action === "SUSPEND" ? "user.suspend" : "user.activate",
      module: "users",
      entityType: "user",
      entityId: userId,
      ip: meta.ip,
      previousValue: { status: target.status },
      newValue: { status: nextStatus },
    }, trx);
  });
}
