import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { canOpenAreaForSubject, hasPermission } from "../../src/domain/admin-permissions";
import { normaliseVideoRef } from "../../src/domain/authoring-rules";
import { buildDrmPlaybackConfig } from "../../src/integrations/video-providers/drm.adapter";
import { verifyBunnyWebhook } from "../../src/integrations/video-providers/bunny.adapter";
import { verifyMuxWebhook } from "../../src/integrations/video-providers/mux.adapter";
import {
  buildWatermarkPolicy, maskEmail, signPlaybackToken, studentWatermarkCode, verifyPlaybackToken,
} from "../../src/services/playback-security.service";

describe("video RBAC permissions", () => {
  it("grants SUPER_ADMIN all video management and security rights automatically", () => {
    const superAdmin = { role: "SUPER_ADMIN" as const, isSuperAdmin: true, permissionKeys: new Set<string>() };
    expect(canOpenAreaForSubject(superAdmin, "videoSecurity")).toBe(true);
    for (const key of [
      "video.view",
      "video.upload",
      "video.edit",
      "video.delete",
      "video.publish",
      "video.manage",
      "video.security.manage",
    ]) {
      expect(hasPermission(superAdmin, key)).toBe(true);
    }
  });

  it("restricts video.security.manage from ordinary roles unless explicitly granted", () => {
    const instructor = { role: "INSTRUCTOR" as const, permissionKeys: new Set(["overview.view", "courses.view", "video.view", "video.upload", "video.edit"]) };
    expect(canOpenAreaForSubject(instructor, "videoSecurity")).toBe(false);
    expect(hasPermission(instructor, "video.edit")).toBe(true);
    expect(hasPermission(instructor, "video.delete")).toBe(false);
    expect(hasPermission(instructor, "video.security.manage")).toBe(false);

    const customSecAdmin = { role: "INSTRUCTOR" as const, permissionKeys: new Set(["video.security.manage"]) };
    expect(canOpenAreaForSubject(customSecAdmin, "videoSecurity")).toBe(true);

    const student = { role: "LEARNER" as const, permissionKeys: new Set<string>() };
    expect(canOpenAreaForSubject(student, "videoSecurity")).toBe(false);
    expect(hasPermission(student, "video.view")).toBe(false);
  });
});

describe("multi-provider reference normalization", () => {
  it("validates YouTube, Bunny Stream, Mux, and DRM references safely", () => {
    expect(normaliseVideoRef("YOUTUBE", "https://youtu.be/dQw4w9WgXcQ")).toEqual({ ok: true, value: "dQw4w9WgXcQ" });
    expect(normaliseVideoRef("BUNNY", "vid_8a4b9c12-3456")).toEqual({ ok: true, value: "vid_8a4b9c12-3456" });
    expect(normaliseVideoRef("BUNNY", "https://vz-123.b-cdn.net/vid/playlist.m3u8")).toEqual({ ok: true, value: "https://vz-123.b-cdn.net/vid/playlist.m3u8" });
    expect(normaliseVideoRef("MUX", "playback123ABC_45")).toEqual({ ok: true, value: "playback123ABC_45" });
    expect(normaliseVideoRef("DRM", "https://drm.crackncode.com/course/master.m3u8").ok).toBe(true);
    expect(normaliseVideoRef("DRM", "http://insecure.example/master.m3u8").ok).toBe(false);
    expect(normaliseVideoRef("HLS", "javascript:alert(1)").ok).toBe(false);
  });
});

describe("short-lived playback token and watermark security", () => {
  it("signs, verifies, and rejects expired or tampered playback tokens", () => {
    const { token } = signPlaybackToken(
      { sid: "vps_1", uid: "u_1", iid: "item_1", cid: "course_1", prv: "EVS", iph: "abcd" },
      120,
    );
    const ok = verifyPlaybackToken(token);
    expect(ok.valid).toBe(true);
    if (ok.valid) expect(ok.claims.uid).toBe("u_1");

    const tampered = `${token.slice(0, -4)}XXXX`;
    expect(verifyPlaybackToken(tampered)).toEqual({ valid: false, reason: "BAD_SIGNATURE" });

    const expired = signPlaybackToken(
      { sid: "vps_1", uid: "u_1", iid: "item_1", cid: "course_1", prv: "EVS", iph: "abcd" },
      -10,
    );
    expect(verifyPlaybackToken(expired.token)).toEqual({ valid: false, reason: "EXPIRED" });
  });

  it("generates masked email and deterministic student watermark codes server-side", () => {
    expect(maskEmail("arman@example.com")).toBe("ar***@example.com");
    expect(maskEmail("a@example.com")).toBe("a***@example.com");
    expect(studentWatermarkCode("01USER123")).toMatch(/^CNC-[0-9A-F]{8}$/);

    const policy = buildWatermarkPolicy(
      { enabled: true, logoUploadId: null, logoUrl: null, opacity: 0.4, intervalSeconds: 18, size: "MD", showLogo: true, showStudentId: true, showMaskedEmail: true, showTimestamp: true },
      { userId: "01USER123", email: "student@example.com" },
    );
    expect(policy.enabled).toBe(true);
    expect(policy.maskedEmail).toBe("st***@example.com");
    expect(policy.studentIdLabel).toBe(studentWatermarkCode("01USER123"));
    expect(policy.intervalSeconds).toBe(18);
  });

  it("builds Widevine and FairPlay EME config when DRM is active", () => {
    const drm = buildDrmPlaybackConfig(
      { enabled: true, widevineEnabled: true, fairplayEnabled: true, widevineLicenseUrl: "https://drm.test/wv", fairplayLicenseUrl: "https://drm.test/fp", fairplayCertificateUrl: "https://drm.test/fp.cer", blockUnencryptedOnDrmLessons: false },
      false,
    );
    expect(drm).toEqual({
      enabled: true,
      systems: ["WIDEVINE", "FAIRPLAY"],
      licenseProxyUrl: "/api/learn/drm/license",
      fairplayCertificateUrl: "https://drm.test/fp.cer",
    });
  });
});

describe("webhook HMAC verification (Bunny & Mux)", () => {
  it("verifies valid Bunny and Mux HMAC signatures and rejects forged payloads", () => {
    const raw = Buffer.from(JSON.stringify({ VideoGuid: "bunny-vid-1", Status: 3, Length: 240 }));
    const bunnySig = crypto.createHmac("sha256", "bunny-secret").update(raw).digest("hex");
    expect(verifyBunnyWebhook(raw, bunnySig, "bunny-secret")).toBeNull();
    expect(verifyBunnyWebhook(raw, "0".repeat(64), "bunny-secret")).toBe("signature mismatch");

    const now = 1_800_000_000;
    const muxRaw = Buffer.from(JSON.stringify({ type: "video.asset.ready", data: { id: "asset_1", duration: 120 } }));
    const muxHash = crypto.createHmac("sha256", "mux-secret").update(`${now}.`).update(muxRaw).digest("hex");
    expect(verifyMuxWebhook(muxRaw, `t=${now},v1=${muxHash}`, "mux-secret", now + 10)).toBeNull();
    expect(verifyMuxWebhook(muxRaw, `t=${now},v1=${muxHash}`, "mux-secret", now + 400)).toBe("timestamp outside tolerance");
  });
});
