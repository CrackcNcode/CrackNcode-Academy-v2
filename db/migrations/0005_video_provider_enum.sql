-- CrackNCode Academy: add BUNNY, MUX, and DRM to video_provider enum.
-- Kept in its own migration so PostgreSQL commits the new enum values before
-- 0006_video_security_player.sql references them.

ALTER TYPE video_provider ADD VALUE IF NOT EXISTS 'BUNNY';
ALTER TYPE video_provider ADD VALUE IF NOT EXISTS 'MUX';
ALTER TYPE video_provider ADD VALUE IF NOT EXISTS 'DRM';
