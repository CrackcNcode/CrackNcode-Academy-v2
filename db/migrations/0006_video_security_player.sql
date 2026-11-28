-- CrackNCode Academy: Secure Video Player, Multi-Provider Support, Dynamic Watermarking,
-- Concurrent Session Control, Video Access Logs, and Granular Video RBAC Permissions.

-- ─── Lectures Metadata Extension ────────────────────────────────────────────

ALTER TABLE lectures
  ADD COLUMN IF NOT EXISTS provider_asset_id text CHECK (length(provider_asset_id) <= 200),
  ADD COLUMN IF NOT EXISTS security_metadata jsonb NOT NULL DEFAULT '{}';

-- ─── Active Video Playback Sessions (Concurrent Stream Controls) ───────────

CREATE TABLE video_playback_sessions (
  id              text PRIMARY KEY,
  user_id         text NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  course_id       text NOT NULL REFERENCES courses (id) ON DELETE CASCADE,
  item_id         text NOT NULL REFERENCES course_items (id) ON DELETE CASCADE,
  provider        video_provider NOT NULL,
  token_id        text NOT NULL UNIQUE,
  ip              inet,
  user_agent_hash text,
  device_label    text CHECK (length(device_label) <= 120),
  expires_at      timestamptz(3) NOT NULL,
  last_seen_at    timestamptz(3) NOT NULL DEFAULT now(),
  revoked_at      timestamptz(3),
  revoke_reason   text CHECK (length(revoke_reason) <= 200),
  created_at      timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX video_playback_sessions_active_idx ON video_playback_sessions (user_id, revoked_at, expires_at DESC);
CREATE INDEX video_playback_sessions_item_idx ON video_playback_sessions (item_id, created_at DESC);

-- ─── Video Access & Suspicious Activity Logs ────────────────────────────────

CREATE TABLE video_access_logs (
  id         text PRIMARY KEY,
  user_id    text REFERENCES users (id) ON DELETE SET NULL,
  course_id  text REFERENCES courses (id) ON DELETE SET NULL,
  item_id    text REFERENCES course_items (id) ON DELETE SET NULL,
  session_id text REFERENCES video_playback_sessions (id) ON DELETE SET NULL,
  provider   text,
  event_type text NOT NULL,
  severity   text NOT NULL DEFAULT 'INFO' CHECK (severity IN ('INFO', 'WARNING', 'HIGH')),
  ip         inet,
  user_agent text CHECK (length(user_agent) <= 300),
  details    jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz(3) NOT NULL DEFAULT now()
);
CREATE INDEX video_access_logs_recent_idx ON video_access_logs (created_at DESC, id DESC);
CREATE INDEX video_access_logs_user_idx ON video_access_logs (user_id, created_at DESC);
CREATE INDEX video_access_logs_severity_idx ON video_access_logs (severity, created_at DESC);

-- ─── Granular Video Permissions & Role Mappings ─────────────────────────────

INSERT INTO permissions (id, key, module, action, description) VALUES
  ('perm_video_view', 'video.view', 'video', 'view', 'View video lessons, provider info, and video library metadata'),
  ('perm_video_upload', 'video.upload', 'video', 'upload', 'Upload or register new video assets'),
  ('perm_video_edit', 'video.edit', 'video', 'edit', 'Edit or replace lecture video sources and settings'),
  ('perm_video_delete', 'video.delete', 'video', 'delete', 'Remove video references and archive video assets'),
  ('perm_video_publish', 'video.publish', 'video', 'publish', 'Publish or mark video lessons ready/previewable'),
  ('perm_video_manage', 'video.manage', 'video', 'manage', 'Full video library and provider management across courses'),
  ('perm_video_security_manage', 'video.security.manage', 'video', 'security_manage', 'Configure global watermark, DRM, concurrent session, and video security policies')
ON CONFLICT (key) DO NOTHING;

-- Super Admin receives all video permissions (plus automatic code-level wildcard).
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_super_admin', id FROM permissions
WHERE module = 'video'
ON CONFLICT DO NOTHING;

-- Ordinary Admin and Course Manager receive operational video permissions (excluding global video.security.manage).
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_admin', id FROM permissions
WHERE key IN ('video.view', 'video.upload', 'video.edit', 'video.delete', 'video.publish', 'video.manage')
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_course_manager', id FROM permissions
WHERE key IN ('video.view', 'video.upload', 'video.edit', 'video.delete', 'video.publish', 'video.manage')
ON CONFLICT DO NOTHING;

-- Instructor receives course-scoped video authoring permissions.
INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_instructor', id FROM permissions
WHERE key IN ('video.view', 'video.upload', 'video.edit')
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT 'role_operations_manager', id FROM permissions
WHERE key IN ('video.view')
ON CONFLICT DO NOTHING;

-- ─── Default Global Video Security Policy ───────────────────────────────────

INSERT INTO settings (key, value)
VALUES (
  'video_security',
  '{
    "watermark": {
      "enabled": true,
      "logoUploadId": null,
      "opacity": 0.35,
      "intervalSeconds": 18,
      "size": "MD",
      "showLogo": true,
      "showStudentId": true,
      "showMaskedEmail": true,
      "showTimestamp": true
    },
    "playback": {
      "maxConcurrentSessions": 2,
      "sessionLimitPolicy": "REJECT_NEW",
      "tokenTtlSeconds": 300,
      "allowedProviders": ["EVS", "BUNNY", "MUX", "DRM", "HLS", "MP4", "YOUTUBE"],
      "allowYoutubeOnPaidCourses": true,
      "allowedDomains": []
    },
    "drm": {
      "enabled": false,
      "widevineEnabled": true,
      "fairplayEnabled": false,
      "widevineLicenseUrl": null,
      "fairplayLicenseUrl": null,
      "fairplayCertificateUrl": null,
      "blockUnencryptedOnDrmLessons": false
    }
  }'::jsonb
)
ON CONFLICT (key) DO NOTHING;
