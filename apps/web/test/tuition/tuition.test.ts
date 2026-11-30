import { describe, expect, it } from "vitest";
import { areaForPath } from "@/components/admin/shell/nav";
import {
  APP_STATUS_META,
  MODE_META,
  POST_STATUS_META,
  appStatusLabel,
  modeLabel,
  postStatusLabel,
} from "@/components/tuition/tuition-i18n";

describe("Tuition Marketplace i18n and admin area mapping", () => {
  it("provides English and Bangla labels for modes and statuses", () => {
    for (const m of ["ONLINE", "OFFLINE", "HYBRID"] as const) {
      expect(MODE_META[m]).toBeDefined();
      expect(modeLabel(m, "en").length).toBeGreaterThan(0);
      expect(modeLabel(m, "bn").length).toBeGreaterThan(0);
    }

    for (const s of ["PENDING_REVIEW", "OPEN", "IN_PROGRESS", "CLOSED", "CANCELLED", "REJECTED"] as const) {
      expect(POST_STATUS_META[s]).toBeDefined();
      expect(postStatusLabel(s, "en").length).toBeGreaterThan(0);
      expect(postStatusLabel(s, "bn").length).toBeGreaterThan(0);
    }

    for (const a of ["PENDING", "SHORTLISTED", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const) {
      expect(APP_STATUS_META[a]).toBeDefined();
      expect(appStatusLabel(a, "en").length).toBeGreaterThan(0);
      expect(appStatusLabel(a, "bn").length).toBeGreaterThan(0);
    }
  });

  it("maps /admin/tuition to the tuition area", () => {
    expect(areaForPath("/admin/tuition")).toBe("tuition");
  });
});
