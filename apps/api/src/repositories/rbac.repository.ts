/**
 * Dynamic RBAC data access: roles, permissions, role_permissions, user_roles, and permission_history.
 */
import type { RoleBadge } from "@open-lms/types";
import { db, type Executor } from "../db/kysely";

export interface ActorAccess {
  roles: RoleBadge[];
  permissionKeys: string[];
  isSuperAdmin: boolean;
}

export class RbacRepository {
  /** Load all active roles and permission keys granted to a user. */
  async loadActorAccess(userId: string, exec: Executor = db): Promise<ActorAccess> {
    const roleRows = await exec
      .selectFrom("user_roles as ur")
      .innerJoin("roles as r", "r.id", "ur.role_id")
      .select(["r.id", "r.slug", "r.name", "r.color", "r.is_system"])
      .where("ur.user_id", "=", userId)
      .where("r.status", "=", "ACTIVE")
      .orderBy("r.name", "asc")
      .execute();

    const roles: RoleBadge[] = roleRows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      color: r.color,
      isSystem: r.is_system,
    }));

    const isSuperAdmin = roles.some((r) => r.slug === "super_admin");
    if (!roles.length) return { roles, permissionKeys: [], isSuperAdmin };

    const permRows = await exec
      .selectFrom("role_permissions as rp")
      .innerJoin("permissions as p", "p.id", "rp.permission_id")
      .select("p.key")
      .where("rp.role_id", "in", roles.map((r) => r.id))
      .distinct()
      .execute();

    return {
      roles,
      permissionKeys: permRows.map((p) => p.key),
      isSuperAdmin,
    };
  }

  /** Batch-load active RoleBadges for a list of users. */
  async rolesForUsers(userIds: readonly string[], exec: Executor = db): Promise<Map<string, RoleBadge[]>> {
    const map = new Map<string, RoleBadge[]>();
    if (!userIds.length) return map;
    const rows = await exec
      .selectFrom("user_roles as ur")
      .innerJoin("roles as r", "r.id", "ur.role_id")
      .select(["ur.user_id", "r.id", "r.slug", "r.name", "r.color", "r.is_system"])
      .where("ur.user_id", "in", [...new Set(userIds)])
      .where("r.status", "=", "ACTIVE")
      .orderBy("r.name", "asc")
      .execute();
    for (const r of rows) {
      const list = map.get(r.user_id) ?? [];
      list.push({ id: r.id, slug: r.slug, name: r.name, color: r.color, isSystem: r.is_system });
      map.set(r.user_id, list);
    }
    return map;
  }

  listRoles(status?: "ACTIVE" | "INACTIVE", exec: Executor = db) {
    let q = exec
      .selectFrom("roles as r")
      .leftJoin("departments as d", "d.id", "r.department_id")
      .select([
        "r.id", "r.slug", "r.name", "r.description", "r.color",
        "r.department_id", "d.name as department_name",
        "r.is_system", "r.status", "r.created_by", "r.created_at", "r.updated_at",
      ]);
    if (status) q = q.where("r.status", "=", status);
    return q
      .orderBy("r.is_system", "desc")
      .orderBy("r.name", "asc")
      .execute();
  }

  findRoleById(id: string, exec: Executor = db) {
    return exec
      .selectFrom("roles as r")
      .leftJoin("departments as d", "d.id", "r.department_id")
      .select([
        "r.id", "r.slug", "r.name", "r.description", "r.color",
        "r.department_id", "d.name as department_name",
        "r.is_system", "r.status", "r.created_by", "r.created_at", "r.updated_at",
      ])
      .where("r.id", "=", id)
      .executeTakeFirst();
  }

  findRoleBySlug(slug: string, exec: Executor = db) {
    return exec.selectFrom("roles").selectAll().where("slug", "=", slug).executeTakeFirst();
  }

  listPermissions(exec: Executor = db) {
    return exec.selectFrom("permissions").selectAll().orderBy("module", "asc").orderBy("action", "asc").execute();
  }

  async rolePermissionKeys(roleIds: readonly string[], exec: Executor = db): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (!roleIds.length) return map;
    const rows = await exec
      .selectFrom("role_permissions as rp")
      .innerJoin("permissions as p", "p.id", "rp.permission_id")
      .select(["rp.role_id", "p.key"])
      .where("rp.role_id", "in", [...new Set(roleIds)])
      .execute();
    for (const r of rows) {
      const list = map.get(r.role_id) ?? [];
      list.push(r.key);
      map.set(r.role_id, list);
    }
    return map;
  }

  async roleUserCounts(exec: Executor = db): Promise<Map<string, number>> {
    const rows = await exec
      .selectFrom("user_roles")
      .select(["role_id", (eb) => eb.fn.countAll<number>().as("n")])
      .groupBy("role_id")
      .execute();
    return new Map(rows.map((r) => [r.role_id, Number(r.n)]));
  }

  async userIdsWithRole(roleId: string, exec: Executor = db): Promise<string[]> {
    const rows = await exec.selectFrom("user_roles").select("user_id").where("role_id", "=", roleId).execute();
    return rows.map((r) => r.user_id);
  }

  listPermissionHistory(roleId: string, limit = 50, exec: Executor = db) {
    return exec
      .selectFrom("permission_history")
      .selectAll()
      .where("role_id", "=", roleId)
      .orderBy("created_at", "desc")
      .limit(limit)
      .execute();
  }
}

export const rbacRepo = new RbacRepository();
