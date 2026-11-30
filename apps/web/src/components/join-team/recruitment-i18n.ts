import type { ApplicationStatus, ApplicationType } from "@open-lms/types";
import { pick, type Locale } from "@/lib/i18n";

export const ROLE_META: Record<
  ApplicationType,
  {
    en: string;
    bn: string;
    shortEn: string;
    shortBn: string;
    accentBg: string;
    accentText: string;
    accentBorder: string;
  }
> = {
  TUTOR: {
    en: "Become a Tutor",
    bn: "টিউটর হোন",
    shortEn: "Teach students & earn from tuition",
    shortBn: "শিক্ষার্থীদের পড়ান ও টিউশন থেকে আয় করুন",
    accentBg: "bg-[#F20D18]/10",
    accentText: "text-[#F20D18]",
    accentBorder: "border-[#F20D18]",
  },
  INSTRUCTOR: {
    en: "Become an Instructor",
    bn: "ইন্সট্রাক্টর হোন",
    shortEn: "Create & publish your own courses",
    shortBn: "নিজের কোর্স তৈরি ও প্রকাশ করুন",
    accentBg: "bg-[#0865EE]/10",
    accentText: "text-[#0865EE]",
    accentBorder: "border-[#0865EE]",
  },
  AFFILIATE: {
    en: "Affiliate Partner",
    bn: "অ্যাফিলিয়েট পার্টনার",
    shortEn: "Promote courses & earn commissions",
    shortBn: "কোর্স প্রচার করে কমিশন অর্জন করুন",
    accentBg: "bg-amber-500/10",
    accentText: "text-amber-600 dark:text-amber-400",
    accentBorder: "border-amber-500",
  },
  CAMPUS_AMBASSADOR: {
    en: "Campus Ambassador",
    bn: "ক্যাম্পাস অ্যাম্বাসেডর",
    shortEn: "Represent CrackNCode at your campus",
    shortBn: "আপনার ক্যাম্পাসে CrackNCode-এর প্রতিনিধিত্ব করুন",
    accentBg: "bg-emerald-500/10",
    accentText: "text-emerald-600 dark:text-emerald-400",
    accentBorder: "border-emerald-500",
  },
};

export const STATUS_META: Record<
  ApplicationStatus,
  { en: string; bn: string; tone: "neutral" | "primary" | "success" | "warning" | "danger" }
> = {
  DRAFT: { en: "Draft", bn: "খসড়া", tone: "neutral" },
  SUBMITTED: { en: "Submitted", bn: "জমা দেওয়া হয়েছে", tone: "primary" },
  UNDER_REVIEW: { en: "Under Review", bn: "পর্যালোচনাধীন", tone: "primary" },
  SHORTLISTED: { en: "Shortlisted", bn: "সংক্ষিপ্ত তালিকাভুক্ত", tone: "warning" },
  INTERVIEW_SCHEDULED: { en: "Interview Scheduled", bn: "ইন্টারভিউ নির্ধারিত", tone: "warning" },
  INFO_REQUIRED: { en: "Additional Info Required", bn: "অতিরিক্ত তথ্য প্রয়োজন", tone: "warning" },
  APPROVED: { en: "Approved", bn: "অনুমোদিত", tone: "success" },
  REJECTED: { en: "Rejected", bn: "প্রত্যাখ্যাত", tone: "danger" },
  WITHDRAWN: { en: "Withdrawn", bn: "প্রত্যাহারকৃত", tone: "neutral" },
};

export function roleLabel(type: ApplicationType, locale: Locale): string {
  return pick(locale, ROLE_META[type].bn, ROLE_META[type].en);
}

export function statusLabel(status: ApplicationStatus, locale: Locale): string {
  return pick(locale, STATUS_META[status].bn, STATUS_META[status].en);
}
