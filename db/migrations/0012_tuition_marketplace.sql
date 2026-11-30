-- Forward-only migration: Tuition Marketplace (extends tutor_profiles, adds tuition_posts & tuition_applications)

ALTER TABLE tutor_profiles
  ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS qualification TEXT,
  ADD COLUMN IF NOT EXISTS experience_years TEXT,
  ADD COLUMN IF NOT EXISTS division TEXT,
  ADD COLUMN IF NOT EXISTS district TEXT,
  ADD COLUMN IF NOT EXISTS expected_fee_min INTEGER,
  ADD COLUMN IF NOT EXISTS expected_fee_max INTEGER,
  ADD COLUMN IF NOT EXISTS bio TEXT;

CREATE INDEX IF NOT EXISTS idx_tutor_profiles_status_verified
  ON tutor_profiles (status, is_verified);

CREATE TABLE IF NOT EXISTS tuition_posts (
  id TEXT PRIMARY KEY,
  post_code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  guardian_name TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  contact_email TEXT,
  title TEXT NOT NULL,
  academic_level TEXT NOT NULL,
  subjects JSONB NOT NULL DEFAULT '[]'::jsonb,
  teaching_mode TEXT NOT NULL CHECK (teaching_mode IN ('ONLINE', 'OFFLINE', 'HYBRID')),
  division TEXT,
  district TEXT,
  area TEXT,
  preferred_gender TEXT NOT NULL DEFAULT 'ANY' CHECK (preferred_gender IN ('ANY', 'MALE', 'FEMALE')),
  qualification_req TEXT,
  teaching_days TEXT,
  preferred_time TEXT,
  monthly_budget INTEGER,
  instructions TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('PENDING_REVIEW', 'OPEN', 'IN_PROGRESS', 'CLOSED', 'CANCELLED', 'REJECTED')),
  moderated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  moderated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tuition_posts_status_created
  ON tuition_posts (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tuition_posts_user
  ON tuition_posts (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tuition_posts_mode_location
  ON tuition_posts (teaching_mode, division, district);

CREATE TABLE IF NOT EXISTS tuition_applications (
  id TEXT PRIMARY KEY,
  tuition_post_id TEXT NOT NULL REFERENCES tuition_posts(id) ON DELETE CASCADE,
  tutor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tutor_profile_id TEXT REFERENCES tutor_profiles(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  experience TEXT NOT NULL,
  expected_fee INTEGER,
  availability TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SHORTLISTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tuition_post_id, tutor_user_id)
);

CREATE INDEX IF NOT EXISTS idx_tuition_applications_post
  ON tuition_applications (tuition_post_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tuition_applications_tutor
  ON tuition_applications (tutor_user_id, created_at DESC);

-- Seed granular RBAC permissions for Tuition Marketplace
INSERT INTO permissions (id, key, module, action, description)
VALUES
  ('perm_tuition_view', 'tuition.view', 'tuition', 'view', 'View tuition posts, applications, and tutor directory'),
  ('perm_tuition_manage', 'tuition.manage', 'tuition', 'manage', 'Moderate tuition posts and manage tuition applications'),
  ('perm_tuition_verify', 'tuition.verify', 'tuition', 'verify', 'Verify or suspend tutor marketplace profiles')
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.slug IN ('super-admin', 'admin')
  AND p.module = 'tuition'
ON CONFLICT DO NOTHING;
