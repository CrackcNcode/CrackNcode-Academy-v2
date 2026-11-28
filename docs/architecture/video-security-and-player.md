# CrackNCode Premium — Branded Video Player & Playback Security Architecture

This document summarizes the database changes, permissions, security controls, provider adapters, and API endpoints added in migrations `0005_video_provider_enum.sql` and `0006_video_security_player.sql`.

## 1. Database Schema (`0005` & `0006`)
- **`video_provider` enum:** Extended with `BUNNY`, `MUX`, and `DRM` alongside `EVS`, `HLS`, `MP4`, and `YOUTUBE`.
- **`lectures` table reuse:** Added optional `provider_asset_id` and `security_metadata jsonb` without storing any video binary data in PostgreSQL.
- **`video_playback_sessions`:** Tracks active playback authorization sessions per user (`user_id`, `course_id`, `item_id`, `provider`, `token_id`, `ip`, `user_agent_hash`, `device_label`, `expires_at`, `last_seen_at`, `revoked_at`, `revoke_reason`).
- **`video_access_logs`:** Security audit log recording `PLAYBACK_GRANTED`, `PLAYBACK_DENIED`, `CONCURRENT_LIMIT_HIT`, `CONCURRENT_SESSION_EVICTED`, `SESSION_REVOKED`, `TOKEN_INVALID`, `SUSPICIOUS_IP_DRIFT`, `SUSPICIOUS_MULTI_IP_PLAYBACK`, `WATERMARK_TAMPER_ATTEMPT`, `DRM_LICENSE_ISSUED`, and `DRM_LICENSE_DENIED`.
- **`settings` (`key = 'video_security'`):** Stores global watermark, concurrent session, provider allowlist, and DRM proxy configuration.

## 2. Dynamic Video RBAC Permissions
Seeded into `permissions` and assigned via `role_permissions`:
- `video.view` — Inspect video metadata & provider sources in authoring tools.
- `video.upload` — Attach or upload new video references.
- `video.edit` — Replace or update existing lecture video sources.
- `video.delete` — Remove lecture video references.
- `video.publish` — Publish or mark video lessons ready/previewable.
- `video.manage` — Cross-course video management rights.
- `video.security.manage` — Configure global watermark, DRM, concurrent session rules, and access logs (`role_super_admin` only by default).

Enforced server-side in `apps/api/src/services/curriculum.service.ts` (`getItem`, `updateItem`) and `apps/api/src/services/video-security.service.ts`.

## 3. Multi-Provider Support & Honest Security Boundaries
- **EVS (`integrations/evs.ts`):** Server-side short-lived session minting + webhook verification (`EVS-Signature`).
- **Bunny Stream (`integrations/video-providers/bunny.adapter.ts`):** Server-side CDN SHA-256 signed URLs (`BUNNY_TOKEN_KEY`, `BUNNY_CDN_HOST`, `BUNNY_STREAM_LIBRARY_ID`) + `X-Bunny-Signature` webhook verification (`POST /api/webhooks/bunny`).
- **Mux Video (`integrations/video-providers/mux.adapter.ts`):** RS256 signed playback JWTs (`MUX_SIGNING_KEY_ID`, `MUX_SIGNING_PRIVATE_KEY`) + `Mux-Signature` webhook verification (`POST /api/webhooks/mux`).
- **DRM (`integrations/video-providers/drm.adapter.ts`):** EME (`Widevine` / `FairPlay`) license proxy at `POST /api/learn/drm/license` gated by enrollment, active `video_playback_sessions`, and HMAC `playbackToken`.
- **YouTube Unlisted (`youtube-nocookie.com`):** Wrapped inside CrackNCode's dark player shell (`controls=0&modestbranding=1&iv_load_policy=3&disablekb=1`) so custom controls & dynamic watermarks persist inside fullscreen. **Important:** YouTube provides no DRM encryption; network requests remain inspectable in browser DevTools, and Super Admin can disallow `YOUTUBE` for paid courses in `/admin/video-security`. No fake client-side unrecordable guarantees are claimed.

## 4. API Endpoints
- **Classroom & Security (`/api/learn`):**
  - `POST /api/learn/items/:itemId/playback` — Enrollment/provider/concurrent-limit gated stream authorization returning `Playback` (`sessionId`, `playbackToken`, server-derived `watermarkPolicy`, optional `drm`).
  - `POST /api/learn/items/:itemId/playback/heartbeat` — Validates & extends active session, detects suspicious IP drift, rejects revoked sessions (`403 PLAYBACK_SESSION_REVOKED`).
  - `POST /api/learn/items/:itemId/playback/event` — Records EME/DRM failures & watermark DOM tamper alerts into `video_access_logs`.
  - `POST /api/learn/items/:itemId/playback/end` — Closes active session cleanly.
  - `POST /api/learn/drm/license` — Server-gated DRM license exchange proxy.
- **Super Admin Security Control Plane (`/api/admin/video`):**
  - `GET /api/admin/video/security`, `PATCH /api/admin/video/security`
  - `GET /api/admin/video/sessions`, `POST /api/admin/video/sessions/:id/revoke`
  - `GET /api/admin/video/access-logs`
- **Webhooks (raw-body HMAC verified):**
  - `POST /api/webhooks/evs`, `POST /api/webhooks/bunny`, `POST /api/webhooks/mux`
