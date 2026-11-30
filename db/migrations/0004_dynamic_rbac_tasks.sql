-- CrackNCode Academy: Dynamic RBAC, SUPER_ADMIN protection, Departments, Employees, Tasks, and enriched Audit Logs.

-- ─── Audit Log Enrichment ───────────────────────────────────────────────────

ALTER TABLE audit_log
  ADD COLUMN IF NOT EXISTS module text,
  ADD COLUMN IF NOT EXISTS previous_value jsonb,
  ADD COLUMN IF NOT EXISTS new_value jsonb;

CREATE INDEX IF NOT EXISTS audit_log_module_idx ON audit_log (module, created_at DESC, id DESC);

-- ─── Departments ────────────────────────────────────────────────────────────

CREATE TABLE departments (
  id           text PRIMARY KEY,
  name         text NOT NULL UNIQUE CHECK (length(name) BETWEEN 2 AND 100),
  slug         text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description  text CHECK (length(description) <= 500),
  head_user_id text REFERENCES users (id) ON DELETE SET NULL,
  status       text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at   timestamptz(3) NOT NULL DEFAULT now(),
  updated_at   timestamptz(3) NOT NULL DEFAULT now()
);

-- ─── Dynamic Roles & Granular Permissions ───────────────────────────────────

CREATE TABLE roles (
  id            text PRIMARY KEY,
  slug          text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:_[a-z0-9]+|-[a-z0-9]+)*$'),
  name          text NOT NULL UNIQUE CHECK (length(name) BETWEEN 2 AND 80),
  description   text CHECK (length(description) <= 400),
  color         text NOT NULL DEFAULT '#6366f1',
  department_id text REFERENCES departments (id) ON DELETE SET NULL,
  is_system     boolean NOT NULL DEFAULT false,
  status        text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_by    text REFERENCES users (id) ON DELETE SET NULL,
  created_at    timestamptz(3) NOT NULL DEFAULT now(),
  updated_at    timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE permissions (
  id          text PRIMARY KEY,
  key         text NOT NULL UNIQUE,
  module      text NOT NULL,
  action      text NOT NULL,
  description text,
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (module, action)
);
CREATE INDEX permissions_module_idx ON permissions (module, action);

CREATE TABLE role_permissions (
  role_id       text NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  permission_id text NOT NULL REFERENCES permissions (id) ON DELETE CASCADE,
  granted_by    text REFERENCES users (id) ON DELETE SET NULL,
  created_at    timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_id)
);
CREATE INDEX role_permissions_perm_idx ON role_permissions (permission_id, role_id);

CREATE TABLE user_roles (
  user_id     text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role_id     text NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  assigned_by text REFERENCES users (id) ON DELETE SET NULL,
  created_at  timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);
CREATE INDEX user_roles_role_idx ON user_roles (role_id, user_id);

CREATE TABLE permission_history (
  id           text PRIMARY KEY,
  role_id      text NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
  actor_id     text REFERENCES users (id) ON DELETE SET NULL,
  added_keys   text[] NOT NULL DEFAULT '{}',
  removed_keys text[] NOT NULL DEFAULT '{}',
  note         text CHECK (length(note) <= 300),
  created_at   timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX permission_history_role_idx ON permission_history (role_id, created_at DESC);

-- ─── Employees ──────────────────────────────────────────────────────────────

CREATE TABLE employees (
  id                text PRIMARY KEY,
  user_id           text NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  employee_code     text NOT NULL UNIQUE,
  department_id     text REFERENCES departments (id) ON DELETE SET NULL,
  job_title         text CHECK (length(job_title) <= 100),
  employment_status text NOT NULL DEFAULT 'ACTIVE' CHECK (employment_status IN ('ACTIVE', 'ON_LEAVE', 'TERMINATED')),
  manager_user_id   text REFERENCES users (id) ON DELETE SET NULL,
  hired_at          timestamptz(3) NOT NULL DEFAULT now(),
  created_at        timestamptz(3) NOT NULL DEFAULT now(),
  updated_at        timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX employees_dept_idx ON employees (department_id, employment_status);

-- ─── Task Management ────────────────────────────────────────────────────────

CREATE TABLE tasks (
  id            text PRIMARY KEY,
  title         text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  description   text CHECK (length(description) <= 10000),
  status        text NOT NULL DEFAULT 'PENDING' CHECK (status IN (
                  'PENDING', 'ASSIGNED', 'IN_PROGRESS', 'UNDER_REVIEW',
                  'COMPLETED', 'REJECTED', 'CANCELLED', 'OVERDUE'
                )),
  priority      text NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
  department_id text REFERENCES departments (id) ON DELETE SET NULL,
  created_by    text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  reviewed_by   text REFERENCES users (id) ON DELETE SET NULL,
  due_at        timestamptz(3),
  attachments   jsonb NOT NULL DEFAULT '[]',
  team_visible  boolean NOT NULL DEFAULT false,
  review_note   text CHECK (length(review_note) <= 2000),
  completed_at  timestamptz(3),
  created_at    timestamptz(3) NOT NULL DEFAULT now(),
  updated_at    timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX tasks_status_idx ON tasks (status, priority, due_at);
CREATE INDEX tasks_dept_idx ON tasks (department_id, status);
CREATE INDEX tasks_creator_idx ON tasks (created_by, created_at DESC);

CREATE TABLE task_assignees (
  task_id     text NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  user_id     text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  assigned_by text REFERENCES users (id) ON DELETE SET NULL,
  assigned_at timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY (task_id, user_id)
);
CREATE INDEX task_assignees_user_idx ON task_assignees (user_id, task_id);

CREATE TABLE task_comments (
  id         text PRIMARY KEY,
  task_id    text NOT NULL REFERENCES tasks (id) ON DELETE CASCADE,
  author_id  text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body       text NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  updated_at timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX task_comments_task_idx ON task_comments (task_id, created_at ASC, id ASC);

-- ─── Baseline Seed: Departments, Roles, Permissions & Backfill ──────────────

INSERT INTO departments (id, name, slug, description) VALUES
  ('dept_executive', 'Executive & Leadership', 'executive', 'Platform governance and executive oversight'),
  ('dept_engineering', 'Engineering', 'engineering', 'Platform engineering, curriculum labs, and technical operations'),
  ('dept_academics', 'Instruction & Content', 'academics', 'Course creation, grading, and academic quality'),
  ('dept_finance', 'Finance & Billing', 'finance', 'Revenue, invoices, refunds, plans, and coupons'),
  ('dept_support', 'Customer Support', 'support', 'Learner assistance, moderation, and certificates'),
  ('dept_operations', 'Operations', 'operations', 'Cross-functional operations and task delivery')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO roles (id, slug, name, description, color, department_id, is_system) VALUES
  ('role_super_admin', 'super_admin', 'Super Admin', 'Unrestricted platform owner with automatic access to every module and security control.', '#FF3036', 'dept_executive', true),
  ('role_admin', 'admin', 'Admin', 'Platform administrator with broad operational access excluding Super Admin protection controls.', '#0B4FB3', 'dept_executive', true),
  ('role_operations_manager', 'operations_manager', 'Operations Manager', 'Manages employees, departments, tasks, and operational reporting.', '#6366f1', 'dept_operations', false),
  ('role_finance_manager', 'finance_manager', 'Finance Manager', 'Manages orders, refunds, payments, plans, coupons, and financial analytics.', '#059669', 'dept_finance', true),
  ('role_course_manager', 'course_manager', 'Course Manager', 'Manages courses, categories, instructors, and enrollment reporting.', '#7c3aed', 'dept_academics', false),
  ('role_instructor', 'instructor', 'Instructor', 'Authors assigned courses and reviews learner submissions.', '#d97706', 'dept_academics', true),
  ('role_customer_support', 'customer_support', 'Customer Support', 'Assists learners, manages certificates, and moderates community content.', '#0891b2', 'dept_support', true),
  ('role_employee', 'employee', 'Employee', 'Internal staff member with access to assigned tasks and team workspaces.', '#475569', 'dept_operations', false)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO permissions (id, key, module, action, description) VALUES
  -- Overview / Reports
  ('perm_overview_view', 'overview.view', 'overview', 'view', 'View admin overview dashboard'),
  ('perm_reports_view', 'reports.view', 'reports', 'view', 'View analytics and operational reports'),
  ('perm_reports_export', 'reports.export', 'reports', 'export', 'Export analytics and CSV reports'),
  ('perm_reports_manage', 'reports.manage', 'reports', 'manage', 'Manage reporting configurations'),

  -- Users
  ('perm_users_view', 'users.view', 'users', 'view', 'View user and learner directory'),
  ('perm_users_create', 'users.create', 'users', 'create', 'Create new user accounts'),
  ('perm_users_edit', 'users.edit', 'users', 'edit', 'Edit user profiles and enrollments'),
  ('perm_users_delete', 'users.delete', 'users', 'delete', 'Delete or anonymise user accounts'),
  ('perm_users_manage', 'users.manage', 'users', 'manage', 'Suspend, ban, activate, and manage users'),
  ('perm_users_assign', 'users.assign', 'users', 'assign', 'Assign roles and grants to users'),

  -- Roles & Permissions
  ('perm_roles_view', 'roles.view', 'roles', 'view', 'View custom and system roles'),
  ('perm_roles_create', 'roles.create', 'roles', 'create', 'Create dynamic custom roles'),
  ('perm_roles_edit', 'roles.edit', 'roles', 'edit', 'Edit role details and status'),
  ('perm_roles_delete', 'roles.delete', 'roles', 'delete', 'Delete non-system custom roles'),
  ('perm_roles_manage', 'roles.manage', 'roles', 'manage', 'Duplicate and manage roles'),
  ('perm_permissions_view', 'permissions.view', 'permissions', 'view', 'View permission matrix and history'),
  ('perm_permissions_edit', 'permissions.edit', 'permissions', 'edit', 'Modify role permission assignments'),
  ('perm_permissions_manage', 'permissions.manage', 'permissions', 'manage', 'Full dynamic permission management'),

  -- Employees & Departments
  ('perm_employees_view', 'employees.view', 'employees', 'view', 'View employees and performance'),
  ('perm_employees_create', 'employees.create', 'employees', 'create', 'Create employee profiles'),
  ('perm_employees_edit', 'employees.edit', 'employees', 'edit', 'Edit employee details and departments'),
  ('perm_employees_delete', 'employees.delete', 'employees', 'delete', 'Terminate or remove employee records'),
  ('perm_employees_manage', 'employees.manage', 'employees', 'manage', 'Full employee lifecycle management'),
  ('perm_departments_view', 'departments.view', 'departments', 'view', 'View organization departments'),
  ('perm_departments_create', 'departments.create', 'departments', 'create', 'Create departments'),
  ('perm_departments_edit', 'departments.edit', 'departments', 'edit', 'Edit departments and leads'),
  ('perm_departments_delete', 'departments.delete', 'departments', 'delete', 'Delete departments'),
  ('perm_departments_manage', 'departments.manage', 'departments', 'manage', 'Manage departments'),

  -- Tasks
  ('perm_tasks_view', 'tasks.view', 'tasks', 'view', 'View own or team tasks'),
  ('perm_tasks_create', 'tasks.create', 'tasks', 'create', 'Create tasks'),
  ('perm_tasks_edit', 'tasks.edit', 'tasks', 'edit', 'Edit task details and progress'),
  ('perm_tasks_delete', 'tasks.delete', 'tasks', 'delete', 'Cancel or delete tasks'),
  ('perm_tasks_assign', 'tasks.assign', 'tasks', 'assign', 'Assign and reassign tasks to employees'),
  ('perm_tasks_approve', 'tasks.approve', 'tasks', 'approve', 'Approve submitted tasks'),
  ('perm_tasks_reject', 'tasks.reject', 'tasks', 'reject', 'Reject submitted tasks'),
  ('perm_tasks_manage', 'tasks.manage', 'tasks', 'manage', 'View all tasks and manage team workloads'),

  -- Courses, Grading, Certificates, Moderation
  ('perm_courses_view', 'courses.view', 'courses', 'view', 'View courses and categories'),
  ('perm_courses_create', 'courses.create', 'courses', 'create', 'Create courses'),
  ('perm_courses_edit', 'courses.edit', 'courses', 'edit', 'Edit course curriculum and content'),
  ('perm_courses_delete', 'courses.delete', 'courses', 'delete', 'Archive or delete courses'),
  ('perm_courses_publish', 'courses.publish', 'courses', 'publish', 'Publish or unpublish courses'),
  ('perm_courses_manage', 'courses.manage', 'courses', 'manage', 'Manage all courses and course staff'),
  ('perm_grading_view', 'grading.view', 'grading', 'view', 'View assignment submissions'),
  ('perm_grading_approve', 'grading.approve', 'grading', 'approve', 'Approve graded submissions'),
  ('perm_grading_reject', 'grading.reject', 'grading', 'reject', 'Request changes or reject submissions'),
  ('perm_grading_manage', 'grading.manage', 'grading', 'manage', 'Manage grading queue'),
  ('perm_certificates_view', 'certificates.view', 'certificates', 'view', 'View issued certificates'),
  ('perm_certificates_manage', 'certificates.manage', 'certificates', 'manage', 'Revoke and restore certificates'),
  ('perm_moderation_view', 'moderation.view', 'moderation', 'view', 'View moderation reports'),
  ('perm_moderation_manage', 'moderation.manage', 'moderation', 'manage', 'Resolve reports and moderate content'),

  -- Products, Orders, Payments, Plans, Coupons
  ('perm_products_view', 'products.view', 'products', 'view', 'View sellable courses, plans, and bundles'),
  ('perm_products_create', 'products.create', 'products', 'create', 'Create sellable products'),
  ('perm_products_edit', 'products.edit', 'products', 'edit', 'Edit product pricing'),
  ('perm_products_delete', 'products.delete', 'products', 'delete', 'Archive products'),
  ('perm_products_manage', 'products.manage', 'products', 'manage', 'Full product catalog management'),
  ('perm_orders_view', 'orders.view', 'orders', 'view', 'View orders and invoices'),
  ('perm_orders_edit', 'orders.edit', 'orders', 'edit', 'Update order administrative notes'),
  ('perm_orders_manage', 'orders.manage', 'orders', 'manage', 'Manage orders and refunds'),
  ('perm_payments_view', 'payments.view', 'payments', 'view', 'View payment and transaction records'),
  ('perm_payments_manage', 'payments.manage', 'payments', 'manage', 'Process refunds and payment controls'),
  ('perm_plans_view', 'plans.view', 'plans', 'view', 'View subscription plans and bundles'),
  ('perm_plans_manage', 'plans.manage', 'plans', 'manage', 'Manage subscription plans and bundles'),
  ('perm_coupons_view', 'coupons.view', 'coupons', 'view', 'View discount coupons'),
  ('perm_coupons_manage', 'coupons.manage', 'coupons', 'manage', 'Create and manage coupons'),

  -- Audit & Settings
  ('perm_audit_view', 'audit.view', 'audit', 'view', 'View system activity and audit logs'),
  ('perm_audit_export', 'audit.export', 'audit', 'export', 'Export audit logs'),
  ('perm_settings_view', 'settings.view', 'settings', 'view', 'View platform settings and integrations'),
  ('perm_settings_configure', 'settings.configure', 'settings', 'configure', 'Configure integrations and security'),
  ('perm_settings_manage', 'settings.manage', 'settings', 'manage', 'Manage all academy and system settings')
ON CONFLICT (key) DO NOTHING;

-- Super Admin holds every permission in the matrix (plus automatic code-level wildcard).
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_super_admin', id FROM permissions
ON CONFLICT DO NOTHING;

-- Admin holds operational permissions (cannot manage Super Admin or permission schema directly unless Super Admin).
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_admin', id FROM permissions
WHERE key NOT IN ('roles.delete', 'permissions.edit', 'permissions.manage')
ON CONFLICT DO NOTHING;

-- Finance Manager
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_finance_manager', id FROM permissions
WHERE key IN (
  'overview.view', 'reports.view', 'reports.export',
  'orders.view', 'orders.edit', 'orders.manage',
  'payments.view', 'payments.manage',
  'plans.view', 'plans.manage',
  'coupons.view', 'coupons.manage',
  'products.view', 'tasks.view', 'tasks.edit'
)
ON CONFLICT DO NOTHING;

-- Operations Manager
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_operations_manager', id FROM permissions
WHERE key IN (
  'overview.view', 'reports.view', 'reports.export',
  'employees.view', 'employees.create', 'employees.edit', 'employees.manage',
  'departments.view', 'departments.create', 'departments.edit', 'departments.manage',
  'tasks.view', 'tasks.create', 'tasks.edit', 'tasks.assign', 'tasks.approve', 'tasks.reject', 'tasks.manage',
  'users.view'
)
ON CONFLICT DO NOTHING;

-- Course Manager
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_course_manager', id FROM permissions
WHERE key IN (
  'overview.view', 'reports.view',
  'courses.view', 'courses.create', 'courses.edit', 'courses.publish', 'courses.manage',
  'grading.view', 'grading.approve', 'grading.reject', 'grading.manage',
  'certificates.view', 'tasks.view', 'tasks.edit'
)
ON CONFLICT DO NOTHING;

-- Instructor
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_instructor', id FROM permissions
WHERE key IN (
  'overview.view',
  'courses.view', 'courses.create', 'courses.edit',
  'grading.view', 'grading.approve', 'grading.reject',
  'tasks.view', 'tasks.edit'
)
ON CONFLICT DO NOTHING;

-- Customer Support
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_customer_support', id FROM permissions
WHERE key IN (
  'overview.view',
  'users.view', 'users.edit', 'users.manage',
  'courses.view', 'orders.view',
  'grading.view',
  'certificates.view', 'certificates.manage',
  'moderation.view', 'moderation.manage',
  'tasks.view', 'tasks.edit'
)
ON CONFLICT DO NOTHING;

-- Employee
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_employee', id FROM permissions
WHERE key IN ('overview.view', 'tasks.view', 'tasks.edit')
ON CONFLICT DO NOTHING;

-- Promote the local bootstrap admin account to SUPER_ADMIN if present.
UPDATE users
SET role = 'SUPER_ADMIN', updated_at = now()
WHERE email = 'admin@crackncode.example' AND role = 'ADMIN';

-- Backfill user_roles for all existing non-learner accounts.
INSERT INTO user_roles (user_id, role_id)
SELECT u.id,
  CASE u.role
    WHEN 'SUPER_ADMIN' THEN 'role_super_admin'
    WHEN 'ADMIN' THEN 'role_admin'
    WHEN 'FINANCE' THEN 'role_finance_manager'
    WHEN 'SUPPORT' THEN 'role_customer_support'
    WHEN 'INSTRUCTOR' THEN 'role_instructor'
  END
FROM users u
WHERE u.role <> 'LEARNER'
ON CONFLICT DO NOTHING;

-- Create initial employee records for internal staff accounts (SUPER_ADMIN, ADMIN, FINANCE, SUPPORT).
INSERT INTO employees (id, user_id, employee_code, department_id, job_title, employment_status)
SELECT
  'emp_' || substr(u.id, 1, 20),
  u.id,
  'CNC-' || upper(substr(u.id, -6)),
  CASE u.role
    WHEN 'SUPER_ADMIN' THEN 'dept_executive'
    WHEN 'ADMIN' THEN 'dept_executive'
    WHEN 'FINANCE' THEN 'dept_finance'
    WHEN 'SUPPORT' THEN 'dept_support'
    ELSE 'dept_operations'
  END,
  CASE u.role
    WHEN 'SUPER_ADMIN' THEN 'System Owner'
    WHEN 'ADMIN' THEN 'Platform Administrator'
    WHEN 'FINANCE' THEN 'Finance Manager'
    WHEN 'SUPPORT' THEN 'Support Specialist'
    ELSE 'Staff Member'
  END,
  'ACTIVE'
FROM users u
WHERE u.role IN ('SUPER_ADMIN', 'ADMIN', 'FINANCE', 'SUPPORT')
ON CONFLICT (user_id) DO NOTHING;
