/**
 * /api/admin/rbac, /api/admin/org, /api/admin/tasks, and /api/admin/dashboard endpoints.
 */
import { Router } from "express";
import * as ctrl from "../controllers/admin-rbac.controller";
import * as videoCtrl from "../controllers/video-security.controller";
import { authenticate } from "../middleware/auth";

export const router = Router();

// Role-based dynamic dashboard
router.get("/dashboard", authenticate, ctrl.dashboard);

// Dynamic Roles & Permission Matrix
router.get("/rbac/roles", authenticate, ctrl.listRoles);
router.post("/rbac/roles", authenticate, ctrl.createRole);
router.patch("/rbac/roles/:id", authenticate, ctrl.updateRole);
router.post("/rbac/roles/:id/duplicate", authenticate, ctrl.duplicateRole);
router.delete("/rbac/roles/:id", authenticate, ctrl.deleteRole);

router.get("/rbac/permissions", authenticate, ctrl.listPermissions);
router.post("/rbac/permissions", authenticate, ctrl.createPermission);
router.put("/rbac/roles/:id/permissions", authenticate, ctrl.updateRolePermissions);
router.post("/rbac/roles/:id/permissions/copy", authenticate, ctrl.copyRolePermissions);
router.get("/rbac/roles/:id/history", authenticate, ctrl.permissionHistory);

// User Management & Multi-Role Assignment
router.get("/rbac/users", authenticate, ctrl.listUsers);
router.post("/rbac/users", authenticate, ctrl.createUser);
router.put("/rbac/users/:id/roles", authenticate, ctrl.setUserRoles);
router.post("/rbac/users/:id/status", authenticate, ctrl.updateUserStatus);

// Secure User Impersonation ("View as User") & History
router.post("/impersonate/start", authenticate, ctrl.startImpersonation);
router.get("/impersonation-history", authenticate, ctrl.impersonationHistory);

// Departments & Employees
router.get("/org/departments", authenticate, ctrl.listDepartments);
router.post("/org/departments", authenticate, ctrl.createDepartment);
router.patch("/org/departments/:id", authenticate, ctrl.updateDepartment);
router.delete("/org/departments/:id", authenticate, ctrl.deleteDepartment);

router.get("/org/employees", authenticate, ctrl.listEmployees);
router.get("/org/employees/:id", authenticate, ctrl.getEmployee);
router.post("/org/employees", authenticate, ctrl.createEmployee);
router.patch("/org/employees/:id", authenticate, ctrl.updateEmployee);

// Task Management
router.get("/tasks", authenticate, ctrl.listTasks);
router.post("/tasks", authenticate, ctrl.createTask);
router.patch("/tasks/:id", authenticate, ctrl.updateTask);
router.get("/tasks/:id/comments", authenticate, ctrl.listTaskComments);
router.post("/tasks/:id/comments", authenticate, ctrl.addTaskComment);

// Video Security Settings, Active Playback Sessions, and Access Logs
router.get("/video/security", authenticate, videoCtrl.getSecurity);
router.patch("/video/security", authenticate, videoCtrl.updateSecurity);
router.get("/video/sessions", authenticate, videoCtrl.listSessions);
router.post("/video/sessions/:id/revoke", authenticate, videoCtrl.revokeSession);
router.get("/video/access-logs", authenticate, videoCtrl.listAccessLogs);
