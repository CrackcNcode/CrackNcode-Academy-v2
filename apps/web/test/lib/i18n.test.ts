import { describe, expect, it } from "vitest";
import { accessCta, courseIncludes } from "@/lib/course-access";
import { formatDuration, languageName, levelLabel } from "@/lib/duration";
import { errorCopy } from "@/lib/errors";
import { formatDate, formatNumber, intlLocale, pick } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";

describe("i18n helpers", () => {
  it("picks Bangla or English copy", () => {
    expect(pick("bn", "হ্যালো", "Hello")).toBe("হ্যালো");
    expect(pick("en", "হ্যালো", "Hello")).toBe("Hello");
  });

  it("maps intlLocale tags", () => {
    expect(intlLocale("bn")).toBe("bn-BD");
    expect(intlLocale("en")).toBe("en-US");
  });

  it("formats numbers in Bangla and English", () => {
    expect(formatNumber(125, "bn")).toBe("১২৫");
    expect(formatNumber(125, "en")).toBe("125");
  });

  it("formats dates in Bangla and English", () => {
    const d = "2026-03-04T00:00:00Z";
    expect(formatDate(d, "bn").length).toBeGreaterThan(0);
    expect(formatDate(d, "en")).toContain("2026");
  });

  it("formats BDT money cleanly in both locales", () => {
    const bdt = { amountMinor: 250000, currency: "BDT" };
    expect(formatMoney(bdt, { compact: true, locale: "en" })).toBe("৳2,500");
    expect(formatMoney(bdt, { compact: true, locale: "bn" })).toBe("৳২,৫০০");
  });

  it("formats durations, levels, and languages in Bangla and English", () => {
    expect(formatDuration(5400, { locale: "bn" })).toBe("১ ঘণ্টা ৩০ মিনিট");
    expect(formatDuration(5400, { locale: "en" })).toBe("1 h 30 min");
    expect(levelLabel("BEGINNER", "bn")).toBe("শুরু");
    expect(levelLabel("BEGINNER", "en")).toBe("Beginner");
    expect(languageName("bn", "bn")).toBe("বাংলা");
    expect(languageName("en", "bn")).toBe("ইংরেজি");
  });

  it("localizes API error codes", () => {
    expect(errorCopy("UNAUTHENTICATED", undefined, "bn")).toBe("চালিয়ে যেতে সাইন ইন করুন।");
    expect(errorCopy("UNAUTHENTICATED", undefined, "en")).toBe("Sign in to continue.");
  });

  it("localizes course access CTAs and includes", () => {
    const ctaBn = accessCta(
      { id: "c1", slug: "api", access: { state: "FREE" } },
      { locale: "bn" },
    );
    expect(ctaBn.primary?.label).toBe("ফ্রিতে এনরোল করুন");
    const includesBn = courseIncludes(
      { counts: { lectures: 6, quizzes: 1, assignments: 1, articles: 0, pdfs: 0 }, durationSeconds: 3600, certificateEnabled: true },
      (s) => formatDuration(s, { locale: "bn" }),
      "bn",
    );
    expect(includesBn).toContain("কোর্স শেষে সার্টিফিকেট");
  });
});
