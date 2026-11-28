import type { UserSummary } from "./index";
import type { VideoProvider } from "./learning";

export type WatermarkSize = "SM" | "MD" | "LG";
export type WatermarkTimestampFormat = "UTC" | "LOCAL" | "DATE_TIME";
export type SessionLimitPolicy = "REJECT_NEW" | "REVOKE_OLDEST";
export type VideoAccessSeverity = "INFO" | "WARNING" | "HIGH";

export interface PlaybackWatermarkPolicy {
  enabled: boolean;
  logoUrl: string | null;
  opacity: number;
  intervalSeconds: number;
  size: WatermarkSize;
  showLogo: boolean;
  studentIdLabel: string | null;
  maskedEmail: string | null;
  showTimestamp: boolean;
  timestampFormat?: WatermarkTimestampFormat;
  customText?: string | null;
  text: string | null;
}

export interface PlaybackDrmConfig {
  enabled: boolean;
  systems: ("WIDEVINE" | "FAIRPLAY")[];
  licenseProxyUrl: string | null;
  fairplayCertificateUrl: string | null;
}

export interface VideoSecuritySettings {
  watermark: {
    enabled: boolean;
    logoUploadId: string | null;
    logoUrl?: string | null;
    opacity: number;
    intervalSeconds: number;
    size: WatermarkSize;
    showLogo: boolean;
    showStudentId: boolean;
    showMaskedEmail: boolean;
    showFullEmail?: boolean;
    showTimestamp: boolean;
    timestampFormat?: WatermarkTimestampFormat;
    customText?: string | null;
  };
  playback: {
    maxConcurrentSessions: number;
    sessionLimitPolicy: SessionLimitPolicy;
    tokenTtlSeconds: number;
    allowedProviders: VideoProvider[];
    allowYoutubeOnPaidCourses: boolean;
    allowedDomains: string[];
  };
  drm: {
    enabled: boolean;
    widevineEnabled: boolean;
    fairplayEnabled: boolean;
    widevineLicenseUrl: string | null;
    fairplayLicenseUrl: string | null;
    fairplayCertificateUrl: string | null;
    blockUnencryptedOnDrmLessons: boolean;
  };
  /** Read-only server integration readiness flags (never exposes API keys). */
  providersConfigured?: {
    evs: boolean;
    bunny: boolean;
    mux: boolean;
    drm: boolean;
  };
}

export interface VideoPlaybackSessionDto {
  id: string;
  user: UserSummary | null;
  courseId: string;
  courseTitle: string;
  itemId: string;
  itemTitle: string;
  provider: VideoProvider;
  ip: string | null;
  deviceLabel: string | null;
  expiresAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
  revokeReason: string | null;
  createdAt: string;
}

export interface VideoAccessLogDto {
  id: string;
  user: UserSummary | null;
  courseId: string | null;
  itemId: string | null;
  sessionId: string | null;
  provider: string | null;
  eventType: string;
  severity: VideoAccessSeverity;
  ip: string | null;
  userAgent: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}
