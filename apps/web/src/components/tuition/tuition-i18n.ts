import type {
  PreferredTutorGender,
  TuitionApplicationStatus,
  TuitionPostStatus,
  TuitionTeachingMode,
} from "@open-lms/types";
import { pick, type Locale } from "@/lib/i18n";

export const MODE_META: Record<
  TuitionTeachingMode,
  { en: string; bn: string; badgeCls: string }
> = {
  ONLINE: {
    en: "Online",
    bn: "অনলাইন",
    badgeCls: "bg-[#0865EE]/10 text-[#0865EE] border-[#0865EE]/25",
  },
  OFFLINE: {
    en: "Offline / Home",
    bn: "অফলাইন / হোম",
    badgeCls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
  HYBRID: {
    en: "Online & Offline",
    bn: "অনলাইন ও অফলাইন",
    badgeCls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  },
};

export const POST_STATUS_META: Record<
  TuitionPostStatus,
  { en: string; bn: string; tone: "neutral" | "primary" | "success" | "warning" | "danger" }
> = {
  PENDING_REVIEW: { en: "Pending Review", bn: "পর্যালোচনাধীন", tone: "warning" },
  OPEN: { en: "Open", bn: "খোলা", tone: "success" },
  IN_PROGRESS: { en: "Tutor Selected", bn: "টিউটর নির্বাচিত", tone: "primary" },
  CLOSED: { en: "Closed", bn: "বন্ধ", tone: "neutral" },
  CANCELLED: { en: "Cancelled", bn: "বাতিল", tone: "neutral" },
  REJECTED: { en: "Rejected", bn: "প্রত্যাখ্যাত", tone: "danger" },
};

export const APP_STATUS_META: Record<
  TuitionApplicationStatus,
  { en: string; bn: string; tone: "neutral" | "primary" | "success" | "warning" | "danger" }
> = {
  PENDING: { en: "Pending", bn: "অপেক্ষমান", tone: "warning" },
  SHORTLISTED: { en: "Shortlisted", bn: "শর্টলিস্টেড", tone: "primary" },
  ACCEPTED: { en: "Accepted", bn: "গৃহীত", tone: "success" },
  REJECTED: { en: "Rejected", bn: "প্রত্যাখ্যাত", tone: "danger" },
  WITHDRAWN: { en: "Withdrawn", bn: "প্রত্যাহারকৃত", tone: "neutral" },
};

export const GENDER_META: Record<PreferredTutorGender, { en: string; bn: string }> = {
  ANY: { en: "Any Tutor", bn: "যেকোনো টিউটর" },
  MALE: { en: "Male Tutor", bn: "পুরুষ টিউটর" },
  FEMALE: { en: "Female Tutor", bn: "মহিলা টিউটর" },
};

export const DIVISIONS = [
  "Dhaka",
  "Chattogram",
  "Rajshahi",
  "Khulna",
  "Sylhet",
  "Barishal",
  "Rangpur",
  "Mymensingh",
] as const;

export const ACADEMIC_LEVELS = [
  "Class 1–5",
  "Class 6–8",
  "SSC / Class 9–10",
  "HSC / Class 11–12",
  "O-Level / A-Level",
  "University / Admission",
  "Programming & Tech",
  "IELTS / Language",
] as const;

export function modeLabel(mode: TuitionTeachingMode, locale: Locale): string {
  return pick(locale, MODE_META[mode].bn, MODE_META[mode].en);
}

export function postStatusLabel(status: TuitionPostStatus, locale: Locale): string {
  return pick(locale, POST_STATUS_META[status].bn, POST_STATUS_META[status].en);
}

export function appStatusLabel(status: TuitionApplicationStatus, locale: Locale): string {
  return pick(locale, APP_STATUS_META[status].bn, APP_STATUS_META[status].en);
}

export function formatBdt(amount: number | null | undefined, locale: Locale): string {
  if (amount === null || amount === undefined) return "—";
  return `${pick(locale, "৳", "BDT ")}${amount.toLocaleString(locale === "bn" ? "bn-BD" : "en-US")}`;
}
