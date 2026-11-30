# Dynamic RBAC, Protected Super Admin, & Employee Task Management

This document describes the database changes, permission model, authorization enforcement, and API endpoints added in migrations `0003_super_admin_enum.sql` and `0004_dynamic_rbac_tasks.sql`.

## 1. Database Schema Changes

### `0003_super_admin_enum.sql`
- Extends PostgreSQL enum `user_role` with `'SUPER_ADMIN'`.

### `0004_dynamic_rbac_tasks.sql`
- **`audit_log` enrichment:** Adds `module text`, `previous_value jsonb`, `new_value jsonb`, and index `audit_log_module_idx (module, created_at DESC, id DESC)`.
- **`departments`:** Organizational departments (`id`, `name`, `slug`, `description`, `head_user_id`, `status`, timestamps).
- **`roles`:** Dynamic custom and system roles (`id`, `slug`, `name`, `description`, `color`, `department_id`, `is_system`, `status`, `created_by`, timestamps).
- **`permissions`:** Granular `module.action` permission keys (`id`, `key`, `module`, `action`, `description`, `created_at`).
- **`role_permissions`:** Many-to-many join between `roles` and `permissions` with `granted_by` and `created_at`.
- **`user_roles`:** Multi-role assignments per user (`user_id`, `role_id`, `assigned_by`, `created_at`).
- **`permission_history`:** Tracks `added_keys`, `removed_keys`, `note`, and `actor_id` whenever role permissions change.
- **`employees`:** Staff profiles (`id`, `user_id`, `employee_code`, `department_id`, `job_title`, `employment_status`, `manager_user_id`, `hired_at`, timestamps).
- **`tasks`, `task_assignees`, `task_comments`:** Operational tasks supporting statuses `PENDING`, `ASSIGNED`, `IN_PROGRESS`, `UNDER_REVIEW`, `COMPLETED`, `REJECTED`, `CANCELLED`, `OVERDUE`; priorities `LOW`, `MEDIUM`, `HIGH`, `URGENT`; `team_visible` flag; reviewer notes; and threaded comments.

### Initial Seeds & Backfill
- **Departments:** `dept_executive`, `dept_engineering`, `dept_academics`, `dept_finance`, `dept_support`, `dept_operations`.
- **Roles:** `role_super_admin`, `role_admin`, `role_operations_manager`, `role_finance_manager`, `role_course_manager`, `role_instructor`, `role_customer_support`, `role_employee`.
- **Bootstrap:** Promotes `admin@crackncode.example` (if present as `ADMIN`) to `SUPER_ADMIN`, backfills `user_roles` for non-learner accounts, and creates initial `employees` records for `SUPER_ADMIN`, `ADMIN`, `FINANCE`, and `SUPPORT`.

## 2. Authorization & Security Model

- **Protected `SUPER_ADMIN`:**
  - `hasPermission(subject, permissionKey)` and `canOpenAreaForSubject(subject, area)` return `true` automatically when `subject.role === "SUPER_ADMIN"` or `subject.isSuperAdmin === true` (automatic access to existing and future modules).
  - Ordinary admins cannot suspend, ban, erase, modify roles, or modify employee records of a `SUPER_ADMIN` (`TARGET_PROTECTED`), nor assign `role_super_admin` (`SUPER_ADMIN_REQUIRED`).
  - Removing or suspending the last active `SUPER_ADMIN` is blocked (`LAST_SUPER_ADMIN`).
- **Deny-by-default Enforcement & Session Invalidation:**
  - Backend services check `requirePermission(...)`, `requireArea(...)`, or `requireSuperAdmin(...)` from `apps/api/src/middleware/auth.ts` and `apps/api/src/domain/admin-permissions.ts`.
  - Modifying a user's roles/status or changing a role's permissions increments `token_version` and revokes refresh sessions for affected users so stale access tokens are rejected immediately (`401`).
- **Task IDOR Isolation:**
  - Users without `tasks.manage` only access tasks they created, are assigned to, or (when `team_visible = true`) belong to via their `employees.department_id`.

## 3. Permission Keys & Area Mapping (`AREA_PERMISSION_KEYS`)

| Admin Area | Granular Permission Keys |
|---|---|
| `overview` | `overview.view` |
| `courses` | `courses.view`, `courses.create`, `courses.edit`, `courses.publish`, `courses.manage` |
| `learners` | `users.view`, `users.create`, `users.edit`, `users.manage` |
| `grading` | `grading.view`, `grading.approve`, `grading.reject`, `grading.manage` |
| `orders` | `orders.view`, `orders.edit`, `orders.manage`, `payments.view`, `payments.manage` |
| `plans` | `plans.view`, `plans.manage`, `products.view`, `products.manage` |
| `coupons` | `coupons.view`, `coupons.manage` |
| `certificates` | `certificates.view`, `certificates.manage` |
| `moderation` | `moderation.view`, `moderation.manage` |
| `staff` | `users.assign`, `roles.view` |
| `roles` | `roles.view`, `roles.create`, `roles.edit`, `roles.manage` |
| `permissions` | `permissions.view`, `permissions.edit`, `permissions.manage` |
| `employees` | `employees.view`, `employees.create`, `employees.edit`, `employees.manage` |
| `departments` | `departments.view`, `departments.create`, `departments.edit`, `departments.manage` |
| `tasks` | `tasks.view`, `tasks.create`, `tasks.edit`, `tasks.assign`, `tasks.manage` |
| `settings` | `settings.view`, `settings.configure`, `settings.manage` |
| `audit` | `audit.view`, `audit.export` |

Additional seeded permissions include `reports.view`, `reports.export`, `reports.manage`, `users.delete`, `roles.delete`, `employees.delete`, `departments.delete`, `tasks.delete`, `tasks.approve`, `tasks.reject`, `courses.delete`, `products.create`, `products.edit`, `products.delete`, and custom permissions created via the API.

## 4. API Endpoints (`apps/api/src/routes/admin-rbac.routes.ts`)

Mounted under `/api/admin`:
- **Dashboard:** `GET /dashboard`
- **Roles:** `GET /rbac/roles`, `POST /rbac/roles`, `PATCH /rbac/roles/:id`, `POST /rbac/roles/:id/duplicate`, `DELETE /rbac/roles/:id`
- **Permissions:** `GET /rbac/permissions`, `POST /rbac/permissions`, `PUT /rbac/roles/:id/permissions`, `POST /rbac/roles/:id/permissions/copy`, `GET /rbac/roles/:id/history`
- **Users & Multi-Role Assignment:** `GET /rbac/users`, `POST /rbac/users`, `PUT /rbac/users/:id/roles`, `POST /rbac/users/:id/status`
- **Departments:** `GET /org/departments`, `POST /org/departments`, `PATCH /org/departments/:id`, `DELETE /org/departments/:id`
- **Employees:** `GET /org/employees`, `GET /org/employees/:id`, `POST /org/employees`, `PATCH /org/employees/:id`
- **Tasks & Comments:** `GET /tasks`, `POST /tasks`, `PATCH /tasks/:id`, `GET /tasks/:id/comments`, `POST /tasks/:id/comments`
