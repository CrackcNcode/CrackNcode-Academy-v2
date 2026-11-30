/**
 * What the course page offers the viewer, from `CourseDetail.access` (computed by the
 * API; the web app never decides access itself). Pure, so every state is unit-tested.
 */
import type { CourseAccess, Money } from "@open-lms/types";
import { formatNumber, pick, type Locale } from "./i18n";
import { formatMoney } from "./money";

export type CtaAction =
  | { kind: "link"; href: string }
  /** POST /catalog/courses/:slug/enroll, then open the classroom. */
  | { kind: "enroll" };

export interface AccessCta {
  /** The one lit button; null when nothing can be done (UNAVAILABLE). */
  primary: ({ label: string; testId: string } & CtaAction) | null;
  /** A quiet text link under the button. */
  secondary: { label: string; href: string } | null;
  /** One line of plain explanation (why it is locked, what is included). */
  note: string | null;
  /** The price to show above the button, if any. */
  price: Money | null;
  compareAt: Money | null;
  /** True when the viewer already has access (progress shows instead of a price). */
  hasAccess: boolean;
}

export const learnHref = (slug: string, itemId?: string | null) => `/learn/${encodeURIComponent(slug)}${itemId ? `/${encodeURIComponent(itemId)}` : ""}`;

export function checkoutHref(type: "COURSE" | "BUNDLE", id: string, currency?: string | null): string {
  const p = new URLSearchParams({ type, id });
  if (currency) p.set("currency", currency);
  return `/checkout?${p.toString()}`;
}

export const loginHref = (next: string) => `/login?next=${encodeURIComponent(next)}`;
export const signupHref = (next: string) => `/signup?next=${encodeURIComponent(next)}`;

export const LAPSED_COPY: Record<Extract<CourseAccess, { state: "LAPSED" }>["reason"], string> = {
  EXPIRED: "Your access to this course has ended. Your progress is saved.",
  REVOKED: "Your access to this course was removed. Your progress is saved.",
  SUBSCRIPTION_ENDED: "Your plan has ended, so this course is locked. Your progress is saved.",
  REFUNDED: "This purchase was refunded, so the course is locked. Your progress is saved.",
};

export const LAPSED_COPY_BN: Record<Extract<CourseAccess, { state: "LAPSED" }>["reason"], string> = {
  EXPIRED: "এই কোর্সে আপনার অ্যাক্সেসের মেয়াদ শেষ হয়েছে। আপনার অগ্রগতি সংরক্ষিত আছে।",
  REVOKED: "এই কোর্সে আপনার অ্যাক্সেস সরানো হয়েছে। আপনার অগ্রগতি সংরক্ষিত আছে।",
  SUBSCRIPTION_ENDED: "আপনার প্ল্যান শেষ হয়েছে, তাই এই কোর্সটি লক করা। আপনার অগ্রগতি সংরক্ষিত আছে।",
  REFUNDED: "এই ক্রয়টি রিফান্ড করা হয়েছে, তাই কোর্সটি লক করা। আপনার অগ্রগতি সংরক্ষিত আছে।",
};

const base = { primary: null, secondary: null, note: null, price: null, compareAt: null, hasAccess: false } satisfies AccessCta;

export function accessCta(
  course: { id: string; slug: string; access: CourseAccess },
  opts: { currency?: string | null; path?: string; locale?: Locale } = {},
): AccessCta {
  const { access, slug, id } = course;
  const locale = opts.locale ?? "en";
  const path = opts.path ?? `/courses/${encodeURIComponent(slug)}`;
  switch (access.state) {
    case "ENROLLED":
      return {
        ...base,
        hasAccess: true,
        primary: {
          kind: "link",
          href: learnHref(slug, access.resumeItemId),
          label:
            access.progressPercent > 0 || access.completedAt
              ? pick(locale, "শেখা চালিয়ে যান", "Continue learning")
              : pick(locale, "শেখা শুরু করুন", "Start learning"),
          testId: "cta-continue",
        },
        note: access.completedAt ? pick(locale, "আপনি এই কোর্সটি সম্পন্ন করেছেন।", "You completed this course.") : null,
      };
    case "FREE":
      return {
        ...base,
        primary: { kind: "enroll", label: pick(locale, "ফ্রিতে এনরোল করুন", "Enroll for free"), testId: "cta-enroll" },
        note: pick(locale, "সম্পূর্ণ ফ্রি। আপনার অগ্রগতি এবং সার্টিফিকেট সংরক্ষিত থাকবে।", "Free. Your progress and certificate are kept."),
      };
    case "INCLUDED_IN_PLAN":
      return {
        ...base,
        hasAccess: true,
        primary: { kind: "link", href: learnHref(slug), label: pick(locale, "শেখা শুরু করুন", "Start learning"), testId: "cta-start" },
        note: pick(locale, "আপনার প্ল্যানে অন্তর্ভুক্ত।", "Included in your plan."),
      };
    case "PURCHASABLE":
      return {
        ...base,
        price: access.price,
        compareAt: access.compareAt,
        primary: {
          kind: "link",
          href: checkoutHref("COURSE", id, access.price.currency ?? opts.currency),
          label: pick(
            locale,
            `এখনই কিনুন · ${formatMoney(access.price, { compact: true, locale })}`,
            `Buy now · ${formatMoney(access.price, { compact: true })}`,
          ),
          testId: "cta-buy",
        },
        secondary: access.subscriptionAlso ? { label: pick(locale, "অথবা প্ল্যানের সাথে নিন", "or get it with a plan"), href: "/plans" } : null,
      };
    case "SUBSCRIPTION_REQUIRED":
      return {
        ...base,
        primary: { kind: "link", href: "/plans", label: pick(locale, "প্ল্যান দেখুন", "See plans"), testId: "cta-plans" },
        note: pick(locale, "এই কোর্সটি সাবস্ক্রিপশন প্ল্যানের মাধ্যমে পাওয়া যাবে।", "This course is available with a plan."),
      };
    case "LAPSED": {
      const note = locale === "bn" ? LAPSED_COPY_BN[access.reason] : LAPSED_COPY[access.reason];
      if (access.price) {
        return {
          ...base,
          note,
          price: access.price,
          primary: {
            kind: "link",
            href: checkoutHref("COURSE", id, access.price.currency ?? opts.currency),
            label: pick(
              locale,
              `আবার কিনুন · ${formatMoney(access.price, { compact: true, locale })}`,
              `Buy again · ${formatMoney(access.price, { compact: true })}`,
            ),
            testId: "cta-buy-again",
          },
          secondary: access.reason === "SUBSCRIPTION_ENDED" ? { label: pick(locale, "অথবা প্ল্যান নবায়ন করুন", "or renew a plan"), href: "/plans" } : null,
        };
      }
      if (access.reason === "SUBSCRIPTION_ENDED") {
        return { ...base, note, primary: { kind: "link", href: "/plans", label: pick(locale, "প্ল্যান দেখুন", "See plans"), testId: "cta-plans" } };
      }
      return { ...base, note };
    }
    case "UNAVAILABLE":
      return { ...base, note: pick(locale, "এই কোর্সটি এখন আপনার মুদ্রায় বিক্রয়ের জন্য উপলব্ধ নয়।", "This course is not on sale in your currency right now.") };
    case "STAFF":
      return {
        ...base,
        hasAccess: true,
        primary: { kind: "link", href: learnHref(slug), label: pick(locale, "ক্লাসরুম খুলুন (স্টাফ প্রিভিউ)", "Open classroom (staff preview)"), testId: "cta-staff" },
        note: pick(locale, "আপনি এই কোর্সের টিমে আছেন, তাই অগ্রগতি সংরক্ষিত হচ্ছে না।", "You are on this course's team, so progress is not recorded."),
      };
    case "SIGNED_OUT":
      return {
        ...base,
        price: access.price,
        primary: {
          kind: "link",
          href: loginHref(path),
          label: access.free
            ? pick(locale, "ফ্রিতে এনরোল করতে সাইন ইন করুন", "Sign in to enroll for free")
            : pick(locale, "কোর্সটি পেতে সাইন ইন করুন", "Sign in to get this course"),
          testId: "cta-signin",
        },
        secondary: { label: pick(locale, "নতুন? অ্যাকাউন্ট তৈরি করুন", "New here? Create an account"), href: signupHref(path) },
        note: access.free ? pick(locale, "অ্যাকাউন্ট থাকলেই ফ্রি।", "Free with an account.") : null,
      };
  }
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** "This course includes": one plain line per real count, nothing invented. */
export function courseIncludes(
  c: { counts: { lectures: number; quizzes: number; assignments: number; articles: number; pdfs: number }; durationSeconds: number; certificateEnabled: boolean },
  formatDuration: (s: number) => string,
  locale: Locale = "en",
): string[] {
  const out: string[] = [];
  if (c.counts.lectures) {
    if (locale === "bn") {
      const count = formatNumber(c.counts.lectures, "bn");
      out.push(c.durationSeconds > 0 ? `${count}টি ভিডিও লেসন, মোট ${formatDuration(c.durationSeconds)}` : `${count}টি ভিডিও লেসন`);
    } else {
      out.push(c.durationSeconds > 0 ? `${plural(c.counts.lectures, "video lesson", "video lessons")}, ${formatDuration(c.durationSeconds)} in all` : plural(c.counts.lectures, "video lesson", "video lessons"));
    }
  }
  if (c.counts.articles) {
    out.push(locale === "bn" ? `${formatNumber(c.counts.articles, "bn")}টি আর্টিকেল` : plural(c.counts.articles, "article", "articles"));
  }
  if (c.counts.pdfs) {
    out.push(locale === "bn" ? `পড়া বা ডাউনলোডের জন্য ${formatNumber(c.counts.pdfs, "bn")}টি PDF` : plural(c.counts.pdfs, "PDF to read or download", "PDFs to read or download"));
  }
  if (c.counts.quizzes) {
    out.push(locale === "bn" ? `${formatNumber(c.counts.quizzes, "bn")}টি কুইজ` : plural(c.counts.quizzes, "quiz", "quizzes"));
  }
  if (c.counts.assignments) {
    out.push(
      locale === "bn"
        ? `ইন্সট্রাক্টর দ্বারা মূল্যায়িত ${formatNumber(c.counts.assignments, "bn")}টি প্রজেক্ট`
        : plural(c.counts.assignments, "project reviewed by an instructor", "projects reviewed by instructors"),
    );
  }
  if (c.certificateEnabled) {
    out.push(pick(locale, "কোর্স শেষে সার্টিফিকেট", "A certificate when you finish"));
  }
  return out;
}
