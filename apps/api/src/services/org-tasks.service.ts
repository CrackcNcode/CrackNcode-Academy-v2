/**
 * Departments, Employees, Task Management, and Role-Based Dashboards.
 * Enforces strict permission checks and employee task isolation (IDOR protection).
 */
import type {
  DepartmentDto, EmployeeDto, EmploymentStatus, RoleDashboardDto, TaskAttachment, TaskCommentDto,
  TaskDto, TaskPriority, TaskStatus,
} from "@open-lms/types";
import { hasPermission } from "../domain/admin-permissions";
import { isSuperAdmin, requireActive, requireActor, requirePermission, type Actor, type RequestMeta } from "../core/context";
import { withTransaction } from "../core/effects";
import { conflict, forbidden, notFound } from "../core/errors";
import { newId } from "../core/ids";
import { db, type Executor } from "../db/kysely";
import { loadSummaries } from "../presenters/user.presenter";
import { rbacRepo } from "../repositories/rbac.repository";
import { userRepo } from "../repositories/user.repository";
import { hashPassword } from "../security/passwords";
import { audit } from "./audit.service";

function slugifyDept(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "department";
}

function canManageAllTasks(actor: Actor): boolean {
  return isSuperAdmin(actor) || hasPermission(actor, "tasks.manage");
}

// ─── Departments ────────────────────────────────────────────────────────────

export async function listDepartments(actor: Actor): Promise<DepartmentDto[]> {
  requirePermission(actor, "departments.view", "departments.manage", "employees.view", "roles.view", "tasks.view");
  const rows = await db.selectFrom("departments").selectAll().orderBy("name", "asc").execute();
  const counts = await db
    .selectFrom("employees")
    .select(["department_id", (eb) => eb.fn.countAll<number>().as("n")])
    .where("department_id", "is not", null)
    .groupBy("department_id")
    .execute();
  const countMap = new Map(counts.map((c) => [c.department_id!, Number(c.n)]));
  const heads = await loadSummaries(rows.map((r) => r.head_user_id));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    description: r.description,
    headUser: r.head_user_id ? (heads.get(r.head_user_id) ?? null) : null,
    status: r.status as "ACTIVE" | "INACTIVE",
    employeeCount: countMap.get(r.id) ?? 0,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  }));
}

export async function createDepartment(
  actor: Actor,
  input: { name: string; description?: string | null; headUserId?: string | null },
  meta: RequestMeta,
): Promise<DepartmentDto> {
  requirePermission(actor, "departments.create", "departments.manage");
  const id = `dept_${newId()}`;
  const slug = slugifyDept(input.name);
  await withTransaction(async (trx) => {
    const existing = await trx
      .selectFrom("departments")
      .select("id")
      .where((eb) => eb.or([eb("slug", "=", slug), eb("name", "=", input.name.trim())]))
      .executeTakeFirst();
    if (existing) throw conflict("Department already exists", "DEPARTMENT_EXISTS");
    await trx
      .insertInto("departments")
      .values({ id, name: input.name.trim(), slug, description: input.description?.trim() || null, head_user_id: input.headUserId ?? null, status: "ACTIVE" })
      .execute();
    await audit({ actorId: actor.id, action: "department.create", module: "departments", entityType: "department", entityId: id, ip: meta.ip, newValue: input }, trx);
  });
  const list = await listDepartments(actor);
  const found = list.find((d) => d.id === id);
  if (!found) throw notFound("Department not found");
  return found;
}

export async function updateDepartment(
  actor: Actor,
  id: string,
  input: { name?: string; description?: string | null; headUserId?: string | null; status?: "ACTIVE" | "INACTIVE" },
  meta: RequestMeta,
): Promise<DepartmentDto> {
  requirePermission(actor, "departments.edit", "departments.manage");
  await withTransaction(async (trx) => {
    const prev = await trx.selectFrom("departments").selectAll().where("id", "=", id).forUpdate().executeTakeFirst();
    if (!prev) throw notFound("Department not found", "DEPARTMENT_NOT_FOUND");
    await trx
      .updateTable("departments")
      .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
        ...(input.headUserId !== undefined ? { head_user_id: input.headUserId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        updated_at: new Date(),
      })
      .where("id", "=", id)
      .execute();
    await audit({ actorId: actor.id, action: "department.update", module: "departments", entityType: "department", entityId: id, ip: meta.ip, previousValue: prev, newValue: input }, trx);
  });
  const list = await listDepartments(actor);
  const found = list.find((d) => d.id === id);
  if (!found) throw notFound("Department not found");
  return found;
}

export async function deleteDepartment(actor: Actor, id: string, meta: RequestMeta): Promise<void> {
  requirePermission(actor, "departments.delete", "departments.manage");
  await withTransaction(async (trx) => {
    const prev = await trx.selectFrom("departments").selectAll().where("id", "=", id).forUpdate().executeTakeFirst();
    if (!prev) throw notFound("Department not found", "DEPARTMENT_NOT_FOUND");
    const countRow = await trx.selectFrom("employees").select((eb) => eb.fn.countAll<number>().as("n")).where("department_id", "=", id).executeTakeFirst();
    if (Number(countRow?.n ?? 0) > 0) throw conflict("Reassign employees before deleting this department", "DEPARTMENT_IN_USE");
    await trx.deleteFrom("departments").where("id", "=", id).execute();
    await audit({ actorId: actor.id, action: "department.delete", module: "departments", entityType: "department", entityId: id, ip: meta.ip, previousValue: prev }, trx);
  });
}

// ─── Employees ──────────────────────────────────────────────────────────────

async function taskStatsForUsers(userIds: readonly string[], exec: Executor = db) {
  const map = new Map<string, { total: number; completed: number; inProgress: number; overdue: number; underReview: number }>();
  if (!userIds.length) return map;
  const rows = await exec
    .selectFrom("task_assignees as ta")
    .innerJoin("tasks as t", "t.id", "ta.task_id")
    .select(["ta.user_id", "t.status", "t.due_at"])
    .where("ta.user_id", "in", [...new Set(userIds)])
    .execute();
  const now = new Date();
  for (const r of rows) {
    const s = map.get(r.user_id) ?? { total: 0, completed: 0, inProgress: 0, overdue: 0, underReview: 0 };
    s.total += 1;
    if (r.status === "COMPLETED") s.completed += 1;
    else if (r.status === "IN_PROGRESS" || r.status === "ASSIGNED") s.inProgress += 1;
    else if (r.status === "UNDER_REVIEW") s.underReview += 1;
    if (r.status === "OVERDUE" || (r.due_at && r.due_at < now && !["COMPLETED", "CANCELLED"].includes(r.status))) {
      s.overdue += 1;
    }
    map.set(r.user_id, s);
  }
  return map;
}

export async function listEmployees(actor: Actor, q: { departmentId?: string; status?: EmploymentStatus; q?: string }): Promise<EmployeeDto[]> {
  requirePermission(actor, "employees.view", "employees.manage", "tasks.assign", "tasks.manage");
  let query = db
    .selectFrom("employees as e")
    .innerJoin("users as u", "u.id", "e.user_id")
    .leftJoin("departments as d", "d.id", "e.department_id")
    .select([
      "e.id", "e.user_id", "e.employee_code", "e.department_id", "d.name as department_name",
      "e.job_title", "e.employment_status", "e.manager_user_id", "e.hired_at", "e.created_at", "e.updated_at",
      "u.email", "u.status as user_status", "u.totp_enabled", "u.display_name", "u.username",
    ])
    .orderBy("e.created_at", "desc");

  if (q.departmentId) query = query.where("e.department_id", "=", q.departmentId);
  if (q.status) query = query.where("e.employment_status", "=", q.status);
  if (q.q?.trim()) {
    const term = `%${q.q.trim()}%`;
    query = query.where((eb) =>
      eb.or([eb("u.display_name", "ilike", term), eb("u.email", "ilike", term), eb("e.employee_code", "ilike", term), eb("e.job_title", "ilike", term)]),
    );
  }

  const rows = await query.execute();
  const userIds = rows.map((r) => r.user_id);
  const managerIds = rows.map((r) => r.manager_user_id).filter((x): x is string => !!x);
  const [summaries, roleMap, statsMap] = await Promise.all([
    loadSummaries([...userIds, ...managerIds]),
    rbacRepo.rolesForUsers(userIds),
    taskStatsForUsers(userIds),
  ]);

  return rows.map((r) => {
    const uSummary = summaries.get(r.user_id)!;
    return {
      id: r.id,
      userId: r.user_id,
      user: { ...uSummary, email: String(r.email), status: r.user_status, totpEnabled: r.totp_enabled },
      employeeCode: r.employee_code,
      departmentId: r.department_id,
      departmentName: r.department_name ?? null,
      jobTitle: r.job_title,
      employmentStatus: r.employment_status as EmploymentStatus,
      manager: r.manager_user_id ? (summaries.get(r.manager_user_id) ?? null) : null,
      roles: roleMap.get(r.user_id) ?? [],
      hiredAt: r.hired_at.toISOString(),
      taskStats: statsMap.get(r.user_id) ?? { total: 0, completed: 0, inProgress: 0, overdue: 0, underReview: 0 },
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString(),
    };
  });
}

export async function getEmployee(actor: Actor, id: string): Promise<EmployeeDto> {
  requirePermission(actor, "employees.view", "employees.manage");
  const all = await listEmployees(actor, {});
  const found = all.find((e) => e.id === id || e.userId === id);
  if (!found) throw notFound("Employee not found", "EMPLOYEE_NOT_FOUND");
  return found;
}

export async function createEmployee(
  actor: Actor,
  input: {
    userId?: string;
    email?: string;
    username?: string;
    displayName?: string;
    password?: string;
    departmentId?: string | null;
    jobTitle?: string | null;
    managerUserId?: string | null;
    roleIds?: string[];
  },
  meta: RequestMeta,
): Promise<EmployeeDto> {
  requirePermission(actor, "employees.create", "employees.manage");
  const roleIds = [...new Set(input.roleIds ?? ["role_employee"])];
  if (roleIds.includes("role_super_admin") && !isSuperAdmin(actor)) {
    throw forbidden("Only Super Admin may assign Super Admin role", "SUPER_ADMIN_REQUIRED");
  }

  let targetUserId = input.userId ?? "";
  const empId = `emp_${newId()}`;

  await withTransaction(async (trx) => {
    if (!targetUserId) {
      if (!input.email || !input.username || !input.displayName || !input.password) {
        throw conflict("Provide either an existing userId or email, username, displayName, and password", "EMPLOYEE_USER_REQUIRED");
      }
      if (await userRepo.findByEmail(input.email.toLowerCase(), trx)) throw conflict("Email already in use", "EMAIL_TAKEN");
      if (await userRepo.findByUsername(input.username.toLowerCase(), trx)) throw conflict("Username already taken", "USERNAME_TAKEN");
      targetUserId = newId();
      await userRepo.insert(
        {
          id: targetUserId,
          email: input.email.trim().toLowerCase(),
          username: input.username.trim().toLowerCase(),
          display_name: input.displayName.trim(),
          password_hash: await hashPassword(input.password),
          role: "LEARNER",
          status: "ACTIVE",
          email_verified_at: new Date(),
        },
        trx,
      );
    } else {
      const u = await userRepo.findById(targetUserId, trx);
      if (!u) throw notFound("User not found", "USER_NOT_FOUND");
      const existingEmp = await trx.selectFrom("employees").select("id").where("user_id", "=", targetUserId).executeTakeFirst();
      if (existingEmp) throw conflict("This user already has an employee profile", "EMPLOYEE_EXISTS");
    }

    const roles = roleIds.length ? await trx.selectFrom("roles").select(["id", "slug"]).where("id", "in", roleIds).execute() : [];
    for (const r of roles) {
      await trx
        .insertInto("user_roles")
        .values({ user_id: targetUserId, role_id: r.id, assigned_by: actor.id })
        .onConflict((oc) => oc.columns(["user_id", "role_id"]).doNothing())
        .execute();
    }

    await trx
      .insertInto("employees")
      .values({
        id: empId,
        user_id: targetUserId,
        employee_code: `CNC-${targetUserId.slice(-6).toUpperCase()}`,
        department_id: input.departmentId ?? null,
        job_title: input.jobTitle?.trim() || null,
        employment_status: "ACTIVE",
        manager_user_id: input.managerUserId ?? null,
      })
      .execute();

    await audit({
      actorId: actor.id,
      action: "employee.create",
      module: "employees",
      entityType: "employee",
      entityId: empId,
      ip: meta.ip,
      newValue: { userId: targetUserId, departmentId: input.departmentId, jobTitle: input.jobTitle, roleIds },
    }, trx);
  });

  return getEmployee(actor, empId);
}

export async function updateEmployee(
  actor: Actor,
  id: string,
  input: { departmentId?: string | null; jobTitle?: string | null; employmentStatus?: EmploymentStatus; managerUserId?: string | null },
  meta: RequestMeta,
): Promise<EmployeeDto> {
  requirePermission(actor, "employees.edit", "employees.manage");
  await withTransaction(async (trx) => {
    const prev = await trx.selectFrom("employees").selectAll().where("id", "=", id).forUpdate().executeTakeFirst();
    if (!prev) throw notFound("Employee not found", "EMPLOYEE_NOT_FOUND");
    const targetUser = await trx.selectFrom("users").select(["id", "role"]).where("id", "=", prev.user_id).executeTakeFirst();
    if (targetUser?.role === "SUPER_ADMIN" && !isSuperAdmin(actor)) {
      throw forbidden("Ordinary administrators cannot modify a Super Admin employee record", "TARGET_PROTECTED");
    }
    await trx
      .updateTable("employees")
      .set({
        ...(input.departmentId !== undefined ? { department_id: input.departmentId } : {}),
        ...(input.jobTitle !== undefined ? { job_title: input.jobTitle?.trim() || null } : {}),
        ...(input.employmentStatus !== undefined ? { employment_status: input.employmentStatus } : {}),
        ...(input.managerUserId !== undefined ? { manager_user_id: input.managerUserId } : {}),
        updated_at: new Date(),
      })
      .where("id", "=", id)
      .execute();

    await audit({
      actorId: actor.id,
      action: "employee.update",
      module: "employees",
      entityType: "employee",
      entityId: id,
      ip: meta.ip,
      previousValue: prev,
      newValue: input,
    }, trx);
  });
  return getEmployee(actor, id);
}

// ─── Tasks ──────────────────────────────────────────────────────────────────

async function canAccessTask(actor: Actor, task: { id: string; created_by: string; department_id: string | null; team_visible: boolean }, exec: Executor = db): Promise<boolean> {
  if (canManageAllTasks(actor)) return true;
  if (task.created_by === actor.id) return true;
  const assigned = await exec
    .selectFrom("task_assignees")
    .select("user_id")
    .where("task_id", "=", task.id)
    .where("user_id", "=", actor.id)
    .executeTakeFirst();
  if (assigned) return true;
  if (task.team_visible && task.department_id) {
    const emp = await exec.selectFrom("employees").select("department_id").where("user_id", "=", actor.id).executeTakeFirst();
    if (emp?.department_id && emp.department_id === task.department_id) return true;
  }
  return false;
}

async function presentTasks(rows: {
  id: string; title: string; description: string | null; status: string; priority: string;
  department_id: string | null; department_name?: string | null; created_by: string; reviewed_by: string | null;
  due_at: Date | null; attachments: unknown; team_visible: boolean; review_note: string | null;
  completed_at: Date | null; created_at: Date; updated_at: Date;
}[], exec: Executor = db): Promise<TaskDto[]> {
  if (!rows.length) return [];
  const taskIds = rows.map((r) => r.id);
  const [assigneeRows, commentCounts] = await Promise.all([
    exec.selectFrom("task_assignees").select(["task_id", "user_id"]).where("task_id", "in", taskIds).execute(),
    exec.selectFrom("task_comments").select(["task_id", (eb) => eb.fn.countAll<number>().as("n")]).where("task_id", "in", taskIds).groupBy("task_id").execute(),
  ]);

  const userIds = [
    ...rows.map((r) => r.created_by),
    ...rows.map((r) => r.reviewed_by).filter((x): x is string => !!x),
    ...assigneeRows.map((a) => a.user_id),
  ];
  const people = await loadSummaries(userIds, exec);
  const commentMap = new Map(commentCounts.map((c) => [c.task_id, Number(c.n)]));
  const assigneeMap = new Map<string, string[]>();
  for (const a of assigneeRows) {
    const l = assigneeMap.get(a.task_id) ?? [];
    l.push(a.user_id);
    assigneeMap.set(a.task_id, l);
  }
  const now = new Date();

  return rows.map((r) => {
    const effectiveStatus: TaskStatus =
      r.due_at && r.due_at < now && !["COMPLETED", "CANCELLED", "REJECTED"].includes(r.status)
        ? "OVERDUE"
        : (r.status as TaskStatus);
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      status: effectiveStatus,
      priority: r.priority as TaskPriority,
      departmentId: r.department_id,
      departmentName: r.department_name ?? null,
      createdBy: people.get(r.created_by) ?? null,
      reviewedBy: r.reviewed_by ? (people.get(r.reviewed_by) ?? null) : null,
      assignees: (assigneeMap.get(r.id) ?? []).map((uid) => people.get(uid)).filter((x): x is NonNullable<typeof x> => !!x),
      dueAt: r.due_at?.toISOString() ?? null,
      attachments: Array.isArray(r.attachments) ? (r.attachments as TaskAttachment[]) : [],
      teamVisible: r.team_visible,
      reviewNote: r.review_note,
      completedAt: r.completed_at?.toISOString() ?? null,
      commentCount: commentMap.get(r.id) ?? 0,
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString(),
    };
  });
}

export async function listTasks(
  actor: Actor,
  q: { status?: TaskStatus; priority?: TaskPriority; departmentId?: string; assigneeId?: string; q?: string },
): Promise<TaskDto[]> {
  requirePermission(actor, "tasks.view", "tasks.manage");
  let query = db
    .selectFrom("tasks as t")
    .leftJoin("departments as d", "d.id", "t.department_id")
    .select([
      "t.id", "t.title", "t.description", "t.status", "t.priority",
      "t.department_id", "d.name as department_name", "t.created_by", "t.reviewed_by",
      "t.due_at", "t.attachments", "t.team_visible", "t.review_note",
      "t.completed_at", "t.created_at", "t.updated_at",
    ])
    .orderBy("t.created_at", "desc")
    .limit(100);

  if (!canManageAllTasks(actor)) {
    const emp = await db.selectFrom("employees").select("department_id").where("user_id", "=", actor.id).executeTakeFirst();
    query = query.where((eb) => {
      const clauses = [
        eb("t.created_by", "=", actor.id),
        eb("t.id", "in", db.selectFrom("task_assignees").select("task_id").where("user_id", "=", actor.id)),
      ];
      if (emp?.department_id) {
        clauses.push(eb.and([eb("t.team_visible", "=", true), eb("t.department_id", "=", emp.department_id)]));
      }
      return eb.or(clauses);
    });
  }

  if (q.status && q.status !== "OVERDUE") query = query.where("t.status", "=", q.status);
  if (q.priority) query = query.where("t.priority", "=", q.priority);
  if (q.departmentId) query = query.where("t.department_id", "=", q.departmentId);
  if (q.assigneeId) {
    query = query.where("t.id", "in", db.selectFrom("task_assignees").select("task_id").where("user_id", "=", q.assigneeId));
  }
  if (q.q?.trim()) {
    const term = `%${q.q.trim()}%`;
    query = query.where((eb) => eb.or([eb("t.title", "ilike", term), eb("t.description", "ilike", term)]));
  }

  const presented = await presentTasks(await query.execute());
  return q.status === "OVERDUE" ? presented.filter((t) => t.status === "OVERDUE") : presented;
}

export async function createTask(
  actor: Actor,
  input: {
    title: string;
    description?: string | null;
    priority?: TaskPriority;
    departmentId?: string | null;
    dueAt?: string | null;
    assigneeIds?: string[];
    attachments?: TaskAttachment[];
    teamVisible?: boolean;
  },
  meta: RequestMeta,
): Promise<TaskDto> {
  requirePermission(actor, "tasks.create", "tasks.manage");
  const assignees = [...new Set(input.assigneeIds ?? [])];
  if (assignees.length > 0 && !hasPermission(actor, "tasks.assign") && !canManageAllTasks(actor)) {
    throw forbidden("You do not have permission to assign tasks to other employees", "FORBIDDEN_PERMISSION");
  }
  const id = `task_${newId()}`;
  const status: TaskStatus = assignees.length > 0 ? "ASSIGNED" : "PENDING";

  await withTransaction(async (trx) => {
    await trx
      .insertInto("tasks")
      .values({
        id,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        status,
        priority: input.priority ?? "MEDIUM",
        department_id: input.departmentId ?? null,
        created_by: actor.id,
        due_at: input.dueAt ? new Date(input.dueAt) : null,
        attachments: JSON.stringify(input.attachments ?? []),
        team_visible: input.teamVisible ?? false,
      })
      .execute();

    if (assignees.length) {
      await trx
        .insertInto("task_assignees")
        .values(assignees.map((uid) => ({ task_id: id, user_id: uid, assigned_by: actor.id })))
        .execute();
    }

    await audit({
      actorId: actor.id,
      action: "task.create",
      module: "tasks",
      entityType: "task",
      entityId: id,
      ip: meta.ip,
      newValue: { title: input.title, status, priority: input.priority ?? "MEDIUM", assignees },
    }, trx);
  });

  const rows = await db
    .selectFrom("tasks as t")
    .leftJoin("departments as d", "d.id", "t.department_id")
    .select([
      "t.id", "t.title", "t.description", "t.status", "t.priority",
      "t.department_id", "d.name as department_name", "t.created_by", "t.reviewed_by",
      "t.due_at", "t.attachments", "t.team_visible", "t.review_note",
      "t.completed_at", "t.created_at", "t.updated_at",
    ])
    .where("t.id", "=", id)
    .execute();
  return (await presentTasks(rows))[0]!;
}

export async function updateTask(
  actor: Actor,
  id: string,
  input: {
    title?: string;
    description?: string | null;
    status?: TaskStatus;
    priority?: TaskPriority;
    departmentId?: string | null;
    dueAt?: string | null;
    assigneeIds?: string[];
    teamVisible?: boolean;
    reviewNote?: string | null;
  },
  meta: RequestMeta,
): Promise<TaskDto> {
  requirePermission(actor, "tasks.edit", "tasks.manage", "tasks.assign", "tasks.approve", "tasks.reject");

  await withTransaction(async (trx) => {
    const task = await trx.selectFrom("tasks").selectAll().where("id", "=", id).forUpdate().executeTakeFirst();
    if (!task) throw notFound("Task not found", "TASK_NOT_FOUND");
    if (!(await canAccessTask(actor, task, trx))) {
      throw forbidden("You do not have access to this task", "FORBIDDEN_PERMISSION");
    }

    if (input.assigneeIds !== undefined && !hasPermission(actor, "tasks.assign") && !canManageAllTasks(actor)) {
      throw forbidden("Only managers with tasks.assign may reassign tasks", "FORBIDDEN_PERMISSION");
    }
    if ((input.status === "COMPLETED" || input.status === "REJECTED") && !hasPermission(actor, "tasks.approve") && !hasPermission(actor, "tasks.reject") && !canManageAllTasks(actor)) {
      // Assignees move tasks to UNDER_REVIEW; approving/rejecting requires reviewer permission.
      throw forbidden("Submitting work should use UNDER_REVIEW; approval requires tasks.approve", "FORBIDDEN_PERMISSION");
    }

    const nextStatus = input.status ?? task.status;
    const isTerminal = nextStatus === "COMPLETED";

    await trx
      .updateTable("tasks")
      .set({
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
        ...(input.status !== undefined ? { status: nextStatus } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.departmentId !== undefined ? { department_id: input.departmentId } : {}),
        ...(input.dueAt !== undefined ? { due_at: input.dueAt ? new Date(input.dueAt) : null } : {}),
        ...(input.teamVisible !== undefined ? { team_visible: input.teamVisible } : {}),
        ...(input.reviewNote !== undefined ? { review_note: input.reviewNote?.trim() || null } : {}),
        ...(input.status === "COMPLETED" || input.status === "REJECTED" ? { reviewed_by: actor.id } : {}),
        ...(isTerminal ? { completed_at: new Date() } : {}),
        updated_at: new Date(),
      })
      .where("id", "=", id)
      .execute();

    if (input.assigneeIds !== undefined) {
      const unique = [...new Set(input.assigneeIds)];
      await trx.deleteFrom("task_assignees").where("task_id", "=", id).execute();
      if (unique.length) {
        await trx
          .insertInto("task_assignees")
          .values(unique.map((uid) => ({ task_id: id, user_id: uid, assigned_by: actor.id })))
          .execute();
      }
    }

    await audit({
      actorId: actor.id,
      action: input.status && input.status !== task.status ? "task.status_update" : "task.update",
      module: "tasks",
      entityType: "task",
      entityId: id,
      ip: meta.ip,
      previousValue: { status: task.status, priority: task.priority },
      newValue: input,
    }, trx);
  });

  const rows = await db
    .selectFrom("tasks as t")
    .leftJoin("departments as d", "d.id", "t.department_id")
    .select([
      "t.id", "t.title", "t.description", "t.status", "t.priority",
      "t.department_id", "d.name as department_name", "t.created_by", "t.reviewed_by",
      "t.due_at", "t.attachments", "t.team_visible", "t.review_note",
      "t.completed_at", "t.created_at", "t.updated_at",
    ])
    .where("t.id", "=", id)
    .execute();
  return (await presentTasks(rows))[0]!;
}

export async function listTaskComments(actor: Actor, taskId: string): Promise<TaskCommentDto[]> {
  requirePermission(actor, "tasks.view", "tasks.manage");
  const task = await db.selectFrom("tasks").selectAll().where("id", "=", taskId).executeTakeFirst();
  if (!task) throw notFound("Task not found", "TASK_NOT_FOUND");
  if (!(await canAccessTask(actor, task))) throw forbidden("You do not have access to this task", "FORBIDDEN_PERMISSION");

  const rows = await db
    .selectFrom("task_comments")
    .selectAll()
    .where("task_id", "=", taskId)
    .orderBy("created_at", "asc")
    .orderBy("id", "asc")
    .execute();
  const people = await loadSummaries(rows.map((r) => r.author_id));
  return rows.map((r) => ({
    id: r.id,
    taskId: r.task_id,
    author: people.get(r.author_id)!,
    body: r.body,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
  }));
}

export async function addTaskComment(actor: Actor, taskId: string, body: string, meta: RequestMeta): Promise<TaskCommentDto> {
  requirePermission(actor, "tasks.view", "tasks.edit", "tasks.manage");
  const task = await db.selectFrom("tasks").selectAll().where("id", "=", taskId).executeTakeFirst();
  if (!task) throw notFound("Task not found", "TASK_NOT_FOUND");
  if (!(await canAccessTask(actor, task))) throw forbidden("You do not have access to this task", "FORBIDDEN_PERMISSION");

  const id = `tc_${newId()}`;
  const inserted = await withTransaction(async (trx) => {
    const row = await trx
      .insertInto("task_comments")
      .values({ id, task_id: taskId, author_id: actor.id, body: body.trim() })
      .returningAll()
      .executeTakeFirstOrThrow();
    await audit({ actorId: actor.id, action: "task.comment", module: "tasks", entityType: "task", entityId: taskId, ip: meta.ip, newValue: { commentId: id } }, trx);
    return row;
  });
  const people = await loadSummaries([actor.id]);
  return {
    id: inserted.id,
    taskId: inserted.task_id,
    author: people.get(actor.id)!,
    body: inserted.body,
    createdAt: inserted.created_at.toISOString(),
    updatedAt: inserted.updated_at.toISOString(),
  };
}

// ─── Role-Based Dashboard ───────────────────────────────────────────────────

export async function roleDashboard(actor: Actor): Promise<RoleDashboardDto> {
  const a = requireActor(actor);
  requireActive(a);
  if (a.role === "LEARNER" && (!a.permissionKeys || a.permissionKeys.size === 0) && !isSuperAdmin(a)) {
    throw forbidden("You do not have access to the admin dashboard", "FORBIDDEN_AREA");
  }

  const canUsers = hasPermission(a, "users.view") || hasPermission(a, "users.manage");
  const canEmployees = hasPermission(a, "employees.view") || hasPermission(a, "employees.manage");
  const canCourses = hasPermission(a, "courses.view") || hasPermission(a, "courses.manage");
  const canFinance = hasPermission(a, "orders.view") || hasPermission(a, "payments.view") || hasPermission(a, "orders.manage");
  const canGrading = hasPermission(a, "grading.view") || hasPermission(a, "grading.manage");
  const canModeration = hasPermission(a, "moderation.view") || hasPermission(a, "moderation.manage");
  const canAudit = hasPermission(a, "audit.view");
  const canTasks = hasPermission(a, "tasks.view") || hasPermission(a, "tasks.manage");

  const summary: RoleDashboardDto["summary"] = {};

  if (canUsers || isSuperAdmin(a)) {
    const r = await db.selectFrom("users").select((eb) => eb.fn.countAll<number>().as("n")).executeTakeFirst();
    summary.totalUsers = Number(r?.n ?? 0);
  }
  if (canEmployees || isSuperAdmin(a)) {
    const r = await db.selectFrom("employees").select((eb) => eb.fn.countAll<number>().as("n")).executeTakeFirst();
    summary.totalEmployees = Number(r?.n ?? 0);
  }
  if (canCourses || isSuperAdmin(a)) {
    const rows = await db.selectFrom("courses").select(["status", (eb) => eb.fn.countAll<number>().as("n")]).groupBy("status").execute();
    const byStatus = new Map(rows.map((r) => [r.status, Number(r.n)]));
    summary.publishedCourses = byStatus.get("PUBLISHED") ?? 0;
    summary.draftCourses = byStatus.get("DRAFT") ?? 0;
    summary.totalCourses = (byStatus.get("PUBLISHED") ?? 0) + (byStatus.get("DRAFT") ?? 0) + (byStatus.get("ARCHIVED") ?? 0);
  }
  if (canFinance || isSuperAdmin(a)) {
    const [ordersCount, revRows] = await Promise.all([
      db.selectFrom("orders").select((eb) => eb.fn.countAll<number>().as("n")).where("status", "=", "PAID").executeTakeFirst(),
      db.selectFrom("orders").select(["currency", (eb) => eb.fn.sum<number>("total_minor").as("total")]).where("status", "=", "PAID").groupBy("currency").execute(),
    ]);
    summary.totalOrders = Number(ordersCount?.n ?? 0);
    summary.revenueByCurrency = revRows.map((r) => ({ currency: r.currency, amountMinor: Number(r.total ?? 0) }));
  }
  if (canGrading || isSuperAdmin(a)) {
    const r = await db.selectFrom("assignment_submissions").select((eb) => eb.fn.countAll<number>().as("n")).where("status", "=", "SUBMITTED").executeTakeFirst();
    summary.pendingApprovals = Number(r?.n ?? 0);
  }
  if (canModeration || isSuperAdmin(a)) {
    const r = await db.selectFrom("reports").select((eb) => eb.fn.countAll<number>().as("n")).where("status", "=", "OPEN").executeTakeFirst();
    summary.openReports = Number(r?.n ?? 0);
  }

  const myStatsMap = await taskStatsForUsers([a.id]);
  summary.myTasks = myStatsMap.get(a.id) ?? { total: 0, completed: 0, inProgress: 0, overdue: 0, underReview: 0 };

  const recentTasks = canTasks ? (await listTasks(a, {})).slice(0, 8) : [];

  const recentActivity = canAudit
    ? await db
        .selectFrom("audit_log as al")
        .leftJoin("users as u", "u.id", "al.actor_id")
        .select(["al.id", "al.action", "al.module", "al.entity_type", "al.entity_id", "u.display_name as actor_name", "al.created_at"])
        .orderBy("al.created_at", "desc")
        .limit(10)
        .execute()
    : [];

  let employeePerformance: RoleDashboardDto["employeePerformance"] = [];
  if (canEmployees || isSuperAdmin(a)) {
    const emps = await listEmployees(a, { status: "ACTIVE" });
    employeePerformance = emps.slice(0, 10).map((e) => ({
      userId: e.userId,
      displayName: e.user.displayName,
      departmentName: e.departmentName,
      completed: e.taskStats.completed,
      active: e.taskStats.inProgress + e.taskStats.underReview,
      overdue: e.taskStats.overdue,
    }));
  }

  return {
    role: a.role,
    isSuperAdmin: isSuperAdmin(a),
    roles: a.roles ?? [],
    permissionKeys: a.permissionKeys ? [...a.permissionKeys] : [],
    summary,
    recentTasks,
    recentActivity: recentActivity.map((r) => ({
      id: r.id,
      action: r.action,
      module: r.module ?? null,
      entityType: r.entity_type,
      entityId: r.entity_id,
      actorName: r.actor_name ?? null,
      createdAt: r.created_at.toISOString(),
    })),
    employeePerformance,
  };
}
