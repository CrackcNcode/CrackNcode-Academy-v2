-- ─── Secure User Impersonation ("View as User") ─────────────────────────────

CREATE TABLE IF NOT EXISTS impersonation_sessions (
  id text PRIMARY KEY,
  admin_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason text NOT NULL,
  mode text NOT NULL DEFAULT 'READ_ONLY' CHECK (mode IN ('READ_ONLY', 'INTERACTIVE')),
  token_hash text NOT NULL UNIQUE,
  ip text,
  user_agent text,
  expires_at timestamptz(3) NOT NULL,
  ended_at timestamptz(3),
  ended_reason text,
  created_at timestamptz(3) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS impersonation_sessions_recent_idx
  ON impersonation_sessions (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS impersonation_sessions_admin_idx
  ON impersonation_sessions (admin_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS impersonation_sessions_target_idx
  ON impersonation_sessions (target_user_id, created_at DESC);

-- Granular permission: only SUPER_ADMIN gets users.impersonate by default.
INSERT INTO permissions (id, key, module, action, description) VALUES
  ('perm_users_impersonate', 'users.impersonate', 'users', 'impersonate', 'View the platform as another non-super-admin user (secure impersonation)')
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_super_admin', id FROM permissions
WHERE key = 'users.impersonate'
ON CONFLICT DO NOTHING;
