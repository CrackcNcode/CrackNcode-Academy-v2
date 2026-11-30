/**
 * Controllers for Dynamic RBAC, User/Role assignment, Departments, Employees, Tasks, and Role Dashboard.
 */
import type { Request, Response } from "express";
import { z } from "zod";
import { TASK_PRIORITIES, TASK_STATUSES } from "@open-lms/types";
import { id, idParam, parse, text } from "../core/validate";
import { actorOf, meta } from "../middleware/http";
import * as impersonation from "../services/impersonation.service";
import * as org from "../services/org-tasks.service";
import * as rbac from "../services/rbac-admin.service";
import { cookieOptions, IMPERSONATION_COOKIE } from "./auth.controller";

const roleStatus = z.enum(["ACTIVE", "INACTIVE"]);
const empStatus = z.enum(["ACTIVE", "ON_LEAVE", "TERMINATED"]);
const colorHex = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "must be a 6-digit hex color");
const entityId = () => z.string().regex(/^(?:[0-9A-HJKMNP-TV-Z]{26}|(?:role|dept|emp|task|perm)_[a-zA-Z0-9_-]{2,60})$/, "must be an id");
const entityIdParam = z.object({ id: entityId() });

export async function listRoles(req: Request, res: Response) {
  const query = parse(z.object({ status: roleStatus.optional() }), req.query);
  res.json(await rbac.listRoles(actorOf(req), query.status));
}

export async function createRole(req: Request, res: Response) {
  const body = parse(
    z.object({
      name: text(80, 2),
      description: z.string().trim().max(400).nullable().optional(),
      color: colorHex.optional(),
      departmentId: entityId().nullable().optional(),
      permissionKeys: z.array(z.string().trim().min(3).max(80)).max(200).optional(),
    }).strict(),
    req.body,
  );
  res.status(201).json(await rbac.createRole(actorOf(req), body, meta(req)));
}

export async function updateRole(req: Request, res: Response) {
  const { id: roleId } = parse(entityIdParam, req.params);
  const body = parse(
    z.object({
      name: text(80, 2).optional(),
      description: z.string().trim().max(400).nullable().optional(),
      color: colorHex.optional(),
      departmentId: entityId().nullable().optional(),
      status: roleStatus.optional(),
    }).strict(),
    req.body,
  );
  res.json(await rbac.updateRole(actorOf(req), roleId, body, meta(req)));
}

export async function duplicateRole(req: Request, res: Response) {
  const { id: roleId } = parse(entityIdParam, req.params);
  const body = parse(z.object({ name: text(80, 2).optional() }).strict(), req.body ?? {});
  res.status(201).json(await rbac.duplicateRole(actorOf(req), roleId, body, meta(req)));
}

export async function deleteRole(req: Request, res: Response) {
  const { id: roleId } = parse(entityIdParam, req.params);
  await rbac.deleteRole(actorOf(req), roleId, meta(req));
  res.status(204).end();
}

export async function listPermissions(req: Request, res: Response) {
  res.json(await rbac.listPermissions(actorOf(req)));
}

export async function createPermission(req: Request, res: Response) {
  const body = parse(
    z.object({
      module: z.string().trim().min(2).max(40),
      action: z.string().trim().min(2).max(40),
      description: z.string().trim().max(200).optional(),
    }).strict(),
    req.body,
  );
  res.status(201).json(await rbac.createPermission(actorOf(req), body, meta(req)));
}

export async function updateRolePermissions(req: Request, res: Response) {
  const { id: roleId } = parse(entityIdParam, req.params);
  const body = parse(
    z.object({
      permissionKeys: z.array(z.string().trim().min(3).max(80)).max(300),
      note: z.string().trim().max(300).optional(),
    }).strict(),
    req.body,
  );
  res.json(await rbac.updateRolePermissions(actorOf(req), roleId, body, meta(req)));
}

export async function copyRolePermissions(req: Request, res: Response) {
  const { id: roleId } = parse(entityIdParam, req.params);
  const { sourceRoleId } = parse(z.object({ sourceRoleId: entityId() }).strict(), req.body);
  res.json(await rbac.copyRolePermissions(actorOf(req), roleId, sourceRoleId, meta(req)));
}

export async function permissionHistory(req: Request, res: Response) {
  const { id: roleId } = parse(entityIdParam, req.params);
  res.json(await rbac.rolePermissionHistory(actorOf(req), roleId));
}

export async function listUsers(req: Request, res: Response) {
  const q = parse(
    z.object({
      q: z.string().trim().max(120).optional(),
      status: z.enum(["PENDING_VERIFICATION", "ACTIVE", "SUSPENDED", "BANNED", "DEACTIVATED"]).optional(),
      roleId: entityId().optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }).strict(),
    req.query,
  );
  res.json(await rbac.listManagedUsers(actorOf(req), q));
}

export async function createUser(req: Request, res: Response) {
  const body = parse(
    z.object({
      email: z.string().trim().email().max(200),
      username: z.string().trim().regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{1,38}[a-zA-Z0-9]$/, "Invalid username"),
      displayName: text(80, 1),
      password: z.string().min(10).max(128),
      roleIds: z.array(entityId()).max(20).optional(),
      departmentId: entityId().nullable().optional(),
      jobTitle: z.string().trim().max(100).nullable().optional(),
      createEmployeeProfile: z.boolean().optional(),
    }).strict(),
    req.body,
  );
  res.status(201).json(await rbac.createManagedUser(actorOf(req), body, meta(req)));
}

export async function setUserRoles(req: Request, res: Response) {
  const { id: userId } = parse(idParam, req.params);
  const { roleIds } = parse(z.object({ roleIds: z.array(entityId()).max(20) }).strict(), req.body);
  res.json(await rbac.setUserRoles(actorOf(req), userId, roleIds, meta(req)));
}

export async function updateUserStatus(req: Request, res: Response) {
  const { id: userId } = parse(idParam, req.params);
  const { action } = parse(z.object({ action: z.enum(["SUSPEND", "ACTIVATE", "DELETE"]) }).strict(), req.body);
  await rbac.updateUserStatus(actorOf(req), userId, action, meta(req));
  res.status(204).end();
}

export async function listDepartments(req: Request, res: Response) {
  res.json(await org.listDepartments(actorOf(req)));
}

export async function createDepartment(req: Request, res: Response) {
  const body = parse(
    z.object({ name: text(100, 2), description: z.string().trim().max(500).nullable().optional(), headUserId: id().nullable().optional() }).strict(),
    req.body,
  );
  res.status(201).json(await org.createDepartment(actorOf(req), body, meta(req)));
}

export async function updateDepartment(req: Request, res: Response) {
  const { id: deptId } = parse(entityIdParam, req.params);
  const body = parse(
    z.object({
      name: text(100, 2).optional(),
      description: z.string().trim().max(500).nullable().optional(),
      headUserId: id().nullable().optional(),
      status: roleStatus.optional(),
    }).strict(),
    req.body,
  );
  res.json(await org.updateDepartment(actorOf(req), deptId, body, meta(req)));
}

export async function deleteDepartment(req: Request, res: Response) {
  const { id: deptId } = parse(entityIdParam, req.params);
  await org.deleteDepartment(actorOf(req), deptId, meta(req));
  res.status(204).end();
}

export async function listEmployees(req: Request, res: Response) {
  const q = parse(
    z.object({ departmentId: entityId().optional(), status: empStatus.optional(), q: z.string().trim().max(120).optional() }).strict(),
    req.query,
  );
  res.json(await org.listEmployees(actorOf(req), q));
}

export async function getEmployee(req: Request, res: Response) {
  const { id: empId } = parse(entityIdParam, req.params);
  res.json(await org.getEmployee(actorOf(req), empId));
}

export async function createEmployee(req: Request, res: Response) {
  const body = parse(
    z.object({
      userId: id().optional(),
      email: z.string().trim().email().max(200).optional(),
      username: z.string().trim().regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{1,38}[a-zA-Z0-9]$/).optional(),
      displayName: text(80, 1).optional(),
      password: z.string().min(10).max(128).optional(),
      departmentId: entityId().nullable().optional(),
      jobTitle: z.string().trim().max(100).nullable().optional(),
      managerUserId: id().nullable().optional(),
      roleIds: z.array(entityId()).max(20).optional(),
    }).strict(),
    req.body,
  );
  res.status(201).json(await org.createEmployee(actorOf(req), body, meta(req)));
}

export async function updateEmployee(req: Request, res: Response) {
  const { id: empId } = parse(entityIdParam, req.params);
  const body = parse(
    z.object({
      departmentId: entityId().nullable().optional(),
      jobTitle: z.string().trim().max(100).nullable().optional(),
      employmentStatus: empStatus.optional(),
      managerUserId: id().nullable().optional(),
    }).strict(),
    req.body,
  );
  res.json(await org.updateEmployee(actorOf(req), empId, body, meta(req)));
}

export async function listTasks(req: Request, res: Response) {
  const q = parse(
    z.object({
      status: z.enum(TASK_STATUSES).optional(),
      priority: z.enum(TASK_PRIORITIES).optional(),
      departmentId: entityId().optional(),
      assigneeId: id().optional(),
      q: z.string().trim().max(120).optional(),
    }).strict(),
    req.query,
  );
  res.json(await org.listTasks(actorOf(req), q));
}

export async function createTask(req: Request, res: Response) {
  const body = parse(
    z.object({
      title: text(200, 1),
      description: z.string().trim().max(10000).nullable().optional(),
      priority: z.enum(TASK_PRIORITIES).optional(),
      departmentId: entityId().nullable().optional(),
      dueAt: z.string().datetime().nullable().optional(),
      assigneeIds: z.array(id()).max(50).optional(),
      attachments: z.array(z.object({ name: text(120, 1), url: z.string().url().max(500), sizeBytes: z.number().int().nonnegative().optional() }).strict()).max(20).optional(),
      teamVisible: z.boolean().optional(),
    }).strict(),
    req.body,
  );
  res.status(201).json(await org.createTask(actorOf(req), body, meta(req)));
}

export async function updateTask(req: Request, res: Response) {
  const { id: taskId } = parse(entityIdParam, req.params);
  const body = parse(
    z.object({
      title: text(200, 1).optional(),
      description: z.string().trim().max(10000).nullable().optional(),
      status: z.enum(TASK_STATUSES).optional(),
      priority: z.enum(TASK_PRIORITIES).optional(),
      departmentId: entityId().nullable().optional(),
      dueAt: z.string().datetime().nullable().optional(),
      assigneeIds: z.array(id()).max(50).optional(),
      teamVisible: z.boolean().optional(),
      reviewNote: z.string().trim().max(2000).nullable().optional(),
    }).strict(),
    req.body,
  );
  res.json(await org.updateTask(actorOf(req), taskId, body, meta(req)));
}

export async function listTaskComments(req: Request, res: Response) {
  const { id: taskId } = parse(entityIdParam, req.params);
  res.json(await org.listTaskComments(actorOf(req), taskId));
}

export async function addTaskComment(req: Request, res: Response) {
  const { id: taskId } = parse(entityIdParam, req.params);
  const { body } = parse(z.object({ body: text(4000, 1) }).strict(), req.body);
  res.status(201).json(await org.addTaskComment(actorOf(req), taskId, body, meta(req)));
}

export async function dashboard(req: Request, res: Response) {
  res.json(await org.roleDashboard(actorOf(req)));
}

export async function startImpersonation(req: Request, res: Response) {
  const body = parse(
    z.object({
      targetUserId: id(),
      reason: text(500, 3),
      mode: z.enum(["READ_ONLY", "INTERACTIVE"]).optional(),
    }).strict(),
    req.body,
  );
  const started = await impersonation.startImpersonation(actorOf(req), body, meta(req));
  const { impersonationToken, impersonationExpiresAt, ...authResult } = started;
  res.cookie(IMPERSONATION_COOKIE, impersonationToken, cookieOptions(impersonationExpiresAt));
  res.status(200).json(authResult);
}

export async function impersonationHistory(req: Request, res: Response) {
  const q = parse(z.object({ limit: z.coerce.number().int().min(1).max(100).optional() }).strict(), req.query);
  res.json(await impersonation.listImpersonationHistory(actorOf(req), q.limit));
}
