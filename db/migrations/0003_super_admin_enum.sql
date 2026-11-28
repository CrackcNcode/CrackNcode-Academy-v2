-- CrackNCode Academy: add SUPER_ADMIN to user_role enum.
-- Kept in its own migration so PostgreSQL commits the new enum value before
-- 0004_dynamic_rbac_tasks.sql references 'SUPER_ADMIN' in DML statements.

ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';
