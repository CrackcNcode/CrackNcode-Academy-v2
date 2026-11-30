"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Compass,
  FileCheck2,
  GraduationCap,
  Layers,
  Megaphone,
  Rocket,
  Sparkles,
  Users,
} from "lucide-react";
import type { ApplicationType } from "@open-lms/types";
import { Badge, Button, cn } from "@open-lms/ui";
import { api } from "@/lib/api";
import { pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import { ROLE_META } from "./recruitment-i18n";

export function JoinTeamLanding() {
  const { locale } = useLocale();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const cfgQ = useQuery({
    queryKey: qk.recruitment.config,
    queryFn: () => api().recruitment.config(),
    staleTime: 60_000,
    meta: { silent: true },
  });
  const cfg = cfgQ.data;

  const cards: {
    type: ApplicationType;
    icon: typeof GraduationCap;
    ctaEn: string;
    ctaBn: string;
    bulletsEn: string[];
    bulletsBn: string[];
  }[] = [
    {
      type: "TUTOR",
      icon: GraduationCap,
      ctaEn: "Apply as Tutor",
      ctaBn: "টিউটর হিসেবে আবেদন করুন",
      bulletsEn: [
        "Teach students individually or in groups",
        "Select your preferred subjects & curricula",
        "Choose online or offline tuition",
        "Set your availability and preferred locations",
        "Earn through teaching opportunities",
      ],
      bulletsBn: [
        "শিক্ষার্থীদের একক বা গ্রুপে পড়ান",
        "আপনার পছন্দের বিষয় ও কারিকুলাম বেছে নিন",
        "অনলাইন বা অফলাইন টিউশন নির্বাচন করুন",
        "আপনার সময়সূচি ও এলাকা নির্ধারণ করুন",
        "শিক্ষাদানের মাধ্যমে আয়ের সুযোগ",
      ],
    },
    {
      type: "INSTRUCTOR",
      icon: BookOpen,
      ctaEn: "Apply as Instructor",
      ctaBn: "ইন্সট্রাক্টর হিসেবে আবেদন করুন",
      bulletsEn: [
        "Create and publish your own courses",
        "Teach through live or recorded lessons",
        "Share practical real-world knowledge",
        "Earn through approved course sales under our revenue-sharing policy",
      ],
      bulletsBn: [
        "নিজের কোর্স তৈরি ও প্রকাশ করুন",
        "লাইভ বা রেকর্ডেড লেসনের মাধ্যমে শেখান",
        "বাস্তবভিত্তিক ব্যবহারিক জ্ঞান শেয়ার করুন",
        "একাডেমির রেভিনিউ-শেয়ারিং নীতিমালা অনুযায়ী অনুমোদিত কোর্স বিক্রি থেকে আয় করুন",
      ],
    },
    {
      type: "AFFILIATE",
      icon: Megaphone,
      ctaEn: "Apply as Affiliate",
      ctaBn: "অ্যাফিলিয়েট হিসেবে আবেদন করুন",
      bulletsEn: [
        "Promote Academy courses and programs",
        "Get a unique referral link after approval",
        "Track referrals and eligible commissions",
        "Access promotional materials",
      ],
      bulletsBn: [
        "একাডেমির কোর্স ও প্রোগ্রাম প্রচার করুন",
        "অনুমোদনের পর একটি স্বতন্ত্র রেফারেল লিঙ্ক পান",
        "রেফারেল ও প্রাপ্য কমিশন ট্র্যাক করুন",
        "প্রচারণামূলক উপকরণ ব্যবহারের সুবিধা",
      ],
    },
    {
      type: "CAMPUS_AMBASSADOR",
      icon: Users,
      ctaEn: "Apply as Campus Ambassador",
      ctaBn: "ক্যাম্পাস অ্যাম্বাসেডর হিসেবে আবেদন করুন",
      bulletsEn: [
        "Represent CrackNCode Academy at your university or institution",
        "Organize student engagement activities",
        "Promote learning opportunities on campus",
        "Participate in official Academy campaigns",
      ],
      bulletsBn: [
        "আপনার বিশ্ববিদ্যালয় বা প্রতিষ্ঠানে CrackNCode Academy-র প্রতিনিধিত্ব করুন",
        "শিক্ষার্থীদের নিয়ে বিভিন্ন কার্যক্রম আয়োজন করুন",
        "ক্যাম্পাসে শেখার সুযোগ প্রচার করুন",
        "একাডেমির অফিসিয়াল ক্যাম্পেইনে অংশ নিন",
      ],
    },
  ];

  const steps = [
    {
      icon: Compass,
      title: pick(locale, "সুযোগ বেছে নিন", "Choose an opportunity"),
      desc: pick(locale, "টিউটর, ইন্সট্রাক্টর, অ্যাফিলিয়েট বা ক্যাম্পাস অ্যাম্বাসেডর থেকে আপনার উপযুক্ত ভূমিকা বেছে নিন।", "Select the role that fits your skills and goals."),
    },
    {
      icon: ClipboardList,
      title: pick(locale, "আবেদন সম্পন্ন করুন", "Complete the application"),
      desc: pick(locale, "প্রয়োজনীয় তথ্য ও ডকুমেন্ট জমা দিন; চাইলে খসড়া হিসেবে সংরক্ষণও করতে পারেন।", "Fill out the dedicated form and attach supporting documents."),
    },
    {
      icon: FileCheck2,
      title: pick(locale, "একাডেমি টিমের পর্যালোচনা", "Application review"),
      desc: pick(locale, "আমাদের টিম আপনার আবেদন, অভিজ্ঞতা ও যোগ্যতা যাচাই করবে।", "Our recruitment team reviews your profile and details."),
    },
    {
      icon: Users,
      title: pick(locale, "ইন্টারভিউ বা যাচাইকরণ", "Interview or verification"),
      desc: pick(locale, "প্রয়োজনে সংক্ষিপ্ত ইন্টারভিউ বা ডেমো ক্লাস নির্ধারণ করা হতে পারে।", "A short interview or demo session if required for the role."),
    },
    {
      icon: Rocket,
      title: pick(locale, "অনুমোদন ও অনবোর্ডিং", "Approval and onboarding"),
      desc: pick(locale, "অনুমোদিত হলে আপনার প্রোফাইল ও ড্যাশবোর্ড অ্যাক্সেস সক্রিয় হবে।", "Receive approval notice and unlock your dedicated onboarding tools."),
    },
  ];

  const faqs = [
    {
      q: pick(locale, "আমি কি একাধিক ভূমিকার জন্য আবেদন করতে পারব?", "Can I apply for more than one role?"),
      a: pick(
        locale,
        "হ্যাঁ, আপনি টিউটর, ইন্সট্রাক্টর, অ্যাফিলিয়েট বা ক্যাম্পাস অ্যাম্বাসেডরের মধ্যে প্রতিটি আলাদা ভূমিকার জন্য একটি করে সক্রিয় আবেদন জমা দিতে পারবেন।",
        "Yes. You can submit one active application per role type depending on your interests and qualifications.",
      ),
    },
    {
      q: pick(locale, "আবেদন পর্যালোচনা করতে কত সময় লাগে?", "How long does application review take?"),
      a: pick(
        locale,
        "সাধারণত ৫ থেকে ৭ কর্মদিবসের মধ্যে প্রাথমিক পর্যালোচনা সম্পন্ন হয়। আপনার আবেদন ড্যাশবোর্ড ও ইমেইলের মাধ্যমে প্রতিটি আপডেট জানানো হবে।",
        "Initial review typically takes 5 to 7 business days. You can track live status updates anytime in My Applications.",
      ),
    },
    {
      q: pick(locale, "আবেদন অনুমোদন কি নিশ্চিত?", "Is acceptance or income guaranteed?"),
      a: pick(
        locale,
        "না। প্রতিটি আবেদন একাডেমির মানদণ্ড অনুযায়ী পর্যালোচনা করা হয় এবং অনুমোদন ও আয়ের সুযোগ নির্ধারিত নীতিমালার ওপর নির্ভরশীল।",
        "No. Every application goes through our quality review process, and onboarding or earnings depend on approval and active Academy policies.",
      ),
    },
    {
      q: pick(locale, "অসম্পূর্ণ আবেদন কি পরে শেষ করা যাবে?", "Can I save a draft and finish later?"),
      a: pick(
        locale,
        "হ্যাঁ, লগইন করা অবস্থায় 'খসড়া হিসেবে সংরক্ষণ করুন' বাটনে ক্লিক করে পরে যেকোনো সময় আবেদন সম্পন্ন করতে পারবেন।",
        "Yes. Signed-in applicants can save drafts and resume them anytime before final submission.",
      ),
    },
  ];

  return (
    <div className="pb-20">
      {/* Hero */}
      <section
        data-testid="join-team-hero"
        className="relative overflow-hidden border-b border-border bg-white py-16 dark:bg-gradient-to-b dark:from-[#111318] dark:to-background sm:py-24"
      >
        {/* Light Mode: Official CrackNCode Branded Hero Background */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[url('/images/join-team-hero-bg.webp')] bg-cover bg-[position:60%_center] bg-no-repeat dark:hidden sm:bg-center"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-white/30 dark:hidden sm:bg-transparent"
        />
        {/* Dark Mode: Preserved dark theme accents */}
        <div className="pointer-events-none absolute -right-24 -top-24 hidden size-96 rounded-full bg-[#F20D18]/10 blur-3xl dark:block" aria-hidden />
        <div className="pointer-events-none absolute -bottom-24 -left-24 hidden size-96 rounded-full bg-[#0865EE]/10 blur-3xl dark:block" aria-hidden />
        <div className="relative mx-auto max-w-[1200px] px-4 text-center sm:px-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#F20D18]/25 bg-[#F20D18]/10 px-4 py-1 text-xs font-bold uppercase tracking-wider text-[#F20D18]">
            <Sparkles className="size-3.5" />
            {pick(locale, "ক্যারিয়ার ও পার্টনারশিপ", "Careers & Partnerships")}
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-balance font-display text-[36px] font-bold leading-[1.1] tracking-tight text-foreground sm:text-[52px]">
            {pick(locale, "CrackNCode Academy-র সাথে বেড়ে উঠুন", "Grow With CrackNCode Academy")}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-[16px] leading-relaxed text-muted-foreground sm:text-[18px]">
            {pick(
              locale,
              "আপনার জ্ঞান শেয়ার করুন, শিক্ষার্থীদের পড়ান, কোর্স তৈরি করুন এবং আমাদের ক্রমবর্ধমান লার্নিং কমিউনিটির সাথে নতুন সুযোগ তৈরি করুন।",
              "Share your knowledge, teach students, create courses, and build opportunities with our growing learning community.",
            )}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" className="rounded-full bg-[#F20D18] px-7 font-semibold text-white hover:bg-[#F20D18]/90">
              <a href="#opportunities">
                {pick(locale, "সুযোগগুলো দেখুন", "Explore Opportunities")}
                <ArrowRight className="ml-2 size-4" />
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="rounded-full border-neutral-300 bg-white px-7 font-semibold text-[#111318] hover:bg-neutral-50 dark:border-border dark:bg-transparent dark:text-foreground dark:hover:bg-muted"
            >
              <Link href="/join-our-team/my-applications">
                {pick(locale, "আবেদনের অবস্থা দেখুন", "View Application Status")}
              </Link>
            </Button>
          </div>
          {cfg && !cfg.applicationsOpen ? (
            <p className="mt-5 inline-block rounded-full border border-warning/40 bg-warning-soft px-4 py-1.5 text-xs font-semibold text-warning-soft-foreground">
              {pick(locale, "নতুন আবেদন গ্রহণ সাময়িকভাবে বন্ধ আছে।", "New applications are currently paused.")}
            </p>
          ) : null}
        </div>
      </section>

      {/* Four Opportunity Cards */}
      <section id="opportunities" className="mx-auto max-w-[1200px] scroll-mt-24 px-4 pt-16 sm:px-6">
        <div className="mb-10 text-center">
          <h2 className="font-display text-[28px] font-bold tracking-tight sm:text-[34px]">
            {pick(locale, "যুক্ত হওয়ার ৪টি মাধ্যম", "Ways to Join Our Team")}
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">
            {pick(
              locale,
              "আপনার দক্ষতা ও লক্ষ্য অনুযায়ী উপযুক্ত ভূমিকা নির্বাচন করে আবেদন শুরু করুন।",
              "Choose the capacity that matches your expertise and submit a tailored application.",
            )}
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {cards.map((card) => {
            const meta = ROLE_META[card.type];
            const Icon = card.icon;
            const enabled = cfg ? cfg.applicationsOpen && cfg.types[card.type]?.enabled : true;
            return (
              <article
                key={card.type}
                data-testid={`opportunity-card-${card.type.toLowerCase()}`}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-card transition-shadow hover:shadow-card-hover sm:p-7"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className={cn("inline-flex size-12 items-center justify-center rounded-2xl", meta.accentBg, meta.accentText)}>
                      <Icon className="size-6" />
                    </span>
                    {!enabled ? (
                      <Badge tone="neutral">{pick(locale, "বন্ধ", "Closed")}</Badge>
                    ) : (
                      <Badge tone="primary">{pick(locale, "আবেদন চলছে", "Open")}</Badge>
                    )}
                  </div>
                  <h3 className="mt-4 font-display text-[22px] font-bold text-foreground">
                    {pick(locale, meta.bn, meta.en)}
                  </h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {pick(locale, meta.shortBn, meta.shortEn)}
                  </p>
                  <ul className="mt-5 space-y-2.5 text-[14px]">
                    {(locale === "bn" ? card.bulletsBn : card.bulletsEn).map((b) => (
                      <li key={b} className="flex items-start gap-2.5">
                        <CheckCircle2 className={cn("mt-0.5 size-4 shrink-0", meta.accentText)} />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-7 pt-2">
                  <Button
                    asChild={enabled}
                    disabled={!enabled}
                    block
                    size="lg"
                    variant={card.type === "TUTOR" ? "primary" : "outline"}
                    className={card.type === "TUTOR" && enabled ? "bg-[#F20D18] text-white hover:bg-[#F20D18]/90" : ""}
                  >
                    {enabled ? (
                      <Link href={`/join-our-team/apply?type=${card.type}`} data-testid={`apply-${card.type.toLowerCase()}`}>
                        {pick(locale, card.ctaBn, card.ctaEn)}
                        <ArrowRight className="ml-2 size-4" />
                      </Link>
                    ) : (
                      <span>{pick(locale, "বর্তমানে বন্ধ আছে", "Currently Closed")}</span>
                    )}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Why Join & Benefits */}
      <section className="mx-auto mt-20 max-w-[1200px] px-4 sm:px-6">
        <div className="grid gap-8 rounded-3xl border border-border bg-[#F4F5F8] p-8 dark:bg-[#111318] lg:grid-cols-2 lg:p-12">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#0865EE]">
              {pick(locale, "কেন আমাদের সাথে যুক্ত হবেন", "Why Join CrackNCode Academy?")}
            </span>
            <h2 className="mt-3 font-display text-[26px] font-bold leading-tight sm:text-[32px]">
              {pick(
                locale,
                "দক্ষতা ভিত্তিক শিক্ষার সাথে প্রভাব ফেলুন",
                "Make a Measurable Impact on Practical Tech & Academic Learning",
              )}
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
              {pick(
                locale,
                "আমরা এমন একটি প্ল্যাটফর্ম গড়ে তুলছি যেখানে শিক্ষার্থী ও শিক্ষকেরা স্বচ্ছ প্রক্রিয়া, মানসম্মত কন্টেন্ট এবং বাস্তব ক্যারিয়ার প্রবৃদ্ধির সুযোগ পান।",
                "CrackNCode Academy connects educators, creators, partners, and student leaders with learners across Bangladesh through structured tools and transparent policies.",
              )}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                icon: Layers,
                title: pick(locale, "নমনীয় কাজের সময়", "Flexible Collaboration"),
                desc: pick(locale, "আপনার নিজস্ব সময়সূচি অনুযায়ী পড়ান বা কন্টেন্ট তৈরি করুন।", "Work on your own schedule across online or campus initiatives."),
              },
              {
                icon: Award,
                title: pick(locale, "স্বচ্ছ নীতিমালা", "Transparent Policies"),
                desc: pick(locale, "সুস্পষ্ট অনুমোদন প্রক্রিয়া, গাইডলাইন ও রেভিনিউ-শেয়ারিং কাঠামো।", "Clear review guidelines, onboarding steps, and partner terms."),
              },
              {
                icon: GraduationCap,
                title: pick(locale, "আধুনিক প্ল্যাটফর্ম", "Built-in Tools"),
                desc: pick(locale, "কোর্স অথরিং, গ্রেডিং ও ট্র্যাকিংয়ের জন্য সমন্বিত ড্যাশবোর্ড।", "Dedicated dashboards for course authoring, grading, or tracking."),
              },
              {
                icon: Users,
                title: pick(locale, "কমিউনিটি সাপোর্ট", "Growing Community"),
                desc: pick(locale, "দেশজুড়ে শিক্ষার্থী ও মেন্টরদের সাথে সংযোগ গড়ে তুলুন।", "Collaborate with active learners, instructors, and campus leaders."),
              },
            ].map((b) => {
              const Icon = b.icon;
              return (
                <div key={b.title} className="rounded-2xl border border-border bg-card p-5">
                  <Icon className="size-5 text-[#F20D18]" />
                  <h3 className="mt-3 font-display text-[15.5px] font-semibold">{b.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{b.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Application Process */}
      <section className="mx-auto mt-20 max-w-[1200px] px-4 sm:px-6">
        <div className="mb-10 text-center">
          <h2 className="font-display text-[28px] font-bold tracking-tight sm:text-[34px]">
            {pick(locale, "আবেদন প্রক্রিয়া যেভাবে কাজ করে", "How the Application Process Works")}
          </h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((s, idx) => {
            const Icon = s.icon;
            return (
              <div key={s.title} className="relative rounded-2xl border border-border bg-card p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex size-9 items-center justify-center rounded-xl bg-[#F20D18]/10 text-[#F20D18]">
                    <Icon className="size-4" />
                  </span>
                  <span className="font-mono text-xs font-bold text-muted-foreground">0{idx + 1}</span>
                </div>
                <h3 className="mt-4 font-display text-[15.5px] font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto mt-20 max-w-[820px] px-4 sm:px-6">
        <h2 className="mb-6 text-center font-display text-[28px] font-bold tracking-tight">
          {pick(locale, "সচরাচর জিজ্ঞাসিত প্রশ্ন", "Frequently Asked Questions")}
        </h2>
        <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {faqs.map((f, i) => {
            const open = openFaq === i;
            return (
              <div key={f.q}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenFaq(open ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-semibold transition-colors hover:bg-muted/40"
                >
                  <span className="text-[15px]">{f.q}</span>
                  <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
                </button>
                {open ? <p className="px-5 pb-4 text-sm leading-relaxed text-muted-foreground">{f.a}</p> : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto mt-20 max-w-[1200px] px-4 sm:px-6">
        <div className="flex flex-col items-center justify-between gap-6 rounded-3xl bg-[#111318] px-8 py-10 text-center text-white sm:flex-row sm:text-left">
          <div>
            <h2 className="font-display text-[24px] font-bold sm:text-[28px]">
              {pick(locale, "আবেদন করতে প্রস্তুত?", "Ready to Submit Your Application?")}
            </h2>
            <p className="mt-1.5 text-sm text-zinc-300">
              {pick(locale, "আপনার ভূমিকা নির্বাচন করুন এবং কয়েক মিনিটের মধ্যেই আবেদন সম্পন্ন করুন।", "Pick your preferred role and track every step from your applicant dashboard.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="rounded-full bg-[#F20D18] text-white hover:bg-[#F20D18]/90">
              <Link href="/join-our-team/apply">{pick(locale, "এখনই আবেদন করুন", "Start Application")}</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
