import { describe, expect, it } from "vitest";
import { APPLICATION_STATUSES, APPLICATION_TYPES } from "@open-lms/types";
import { areaForPath } from "@/components/admin/shell/nav";
import { ROLE_META, STATUS_META, roleLabel, statusLabel } from "@/components/join-team/recruitment-i18n";

describe("Join Our Team i18n and admin area mapping", () => {
  it("provides both English and Bangla labels for every application type and status", () => {
    for (const type of APPLICATION_TYPES) {
      expect(ROLE_META[type]).toBeDefined();
      expect(roleLabel(type, "en").length).toBeGreaterThan(0);
      expect(roleLabel(type, "bn").length).toBeGreaterThan(0);
    }

    for (const status of APPLICATION_STATUSES) {
      expect(STATUS_META[status]).toBeDefined();
      expect(statusLabel(status, "en").length).toBeGreaterThan(0);
      expect(statusLabel(status, "bn").length).toBeGreaterThan(0);
    }
  });

  it("maps /admin/recruitment routes to the recruitment area", () => {
    expect(areaForPath("/admin/recruitment")).toBe("recruitment");
    expect(areaForPath("/admin/recruitment/settings")).toBe("recruitment");
    expect(areaForPath("/admin/recruitment/app-123")).toBe("recruitment");
  });
});
