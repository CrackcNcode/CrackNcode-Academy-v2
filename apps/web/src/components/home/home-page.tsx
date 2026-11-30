"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Award, CheckCircle2, Search, ShieldCheck } from "lucide-react";
import type { LearningEntry } from "@open-lms/types";
import { Button, Input, Skeleton } from "@open-lms/ui";
import { CourseCover } from "@/components/course/course-cover";
import { ProgressLine } from "@/components/course/progress-line";
import { FullWidth } from "@/components/shell/layouts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { catalogHref } from "@/lib/catalog-filters";
import { learnHref } from "@/lib/course-access";
import { useDisplayCurrency } from "@/lib/currency";
import { useSaveCourse } from "@/lib/hooks/use-save-course";
import { pick, useLocale, type Locale } from "@/lib/i18n";
import { useAcademyMeta } from "@/lib/meta";
import { qk } from "@/lib/query-keys";
import { CourseRail, RailCell, RailTrack } from "./course-rail";

const TOOLS = [
  "JavaScript",
  "Python",
  "React",
  "Next.js",
  "Node.js",
  "TypeScript",
  "PostgreSQL",
  "Git",
  "Figma",
  "Flutter",
  "ChatGPT",
  "Claude",
  "Docker",
];

const LEARNING_PATHS = (locale: Locale) => [
  {
    title: pick(locale, "AI ও অটোমেশন", "AI & Automation"),
    text: pick(
      locale,
      "প্রম্পট, ChatGPT, Claude আর রোজকার ওয়ার্কফ্লো অটোমেশন।",
      "Prompts, ChatGPT, Claude and everyday workflow automation.",
    ),
    href: "/courses?q=AI",
    icon: "/images/icons/ai-robot.webp",
  },
  {
    title: pick(locale, "ডিজাইন ও ক্রিয়েটিভ", "Design & Creative"),
    text: pick(
      locale,
      "UI/UX, ফিগমা আর প্রোডাক্ট ডিজাইনের হাতে-কলমে প্র্যাকটিস।",
      "UI/UX, Figma and hands-on product design practice.",
    ),
    href: "/courses?q=Design",
    icon: "/images/icons/design.webp",
  },
  {
    title: pick(locale, "ওয়েব ও কোডিং", "Web & Coding"),
    text: pick(
      locale,
      "HTML থেকে ফুল-স্ট্যাক React, Next.js ও API ডেভেলপমেন্ট।",
      "From HTML to full-stack React, Next.js and API development.",
    ),
    href: "/courses?q=Web",
    icon: "/images/icons/code.webp",
  },
  {
    title: pick(locale, "ফ্রিল্যান্সিং ও ক্যারিয়ার", "Freelancing & Career"),
    text: pick(
      locale,
      "Fiverr, Upwork, পোর্টফোলিও আর রিমোট চাকরির প্রস্তুতি।",
      "Fiverr, Upwork, portfolio building and remote job prep.",
    ),
    href: "/courses?q=Freelancing",
    icon: "/images/icons/freelancing.webp",
  },
];

const REVIEWS = (locale: Locale) => [
  {
    name: pick(locale, "ফারহানা আক্তার", "Farhana Akter"),
    course: pick(locale, "ফুল-স্ট্যাক ওয়েব ডেভেলপমেন্ট", "Full-Stack Web Development"),
    image: "/images/reviews/farhana.webp",
    text: pick(
      locale,
      "প্রতিটি মডিউলে ছোট ছোট প্রজেক্ট ছিল। কোর্স শেষে পোর্টফোলিওতে তিনটি লাইভ সাইট — চাকরির ইন্টারভিউতেই কাজে এসেছে।",
      "Every module had a small project. By the end I had three live sites in my portfolio — they came in handy right at job interviews.",
    ),
  },
  {
    name: pick(locale, "রিয়াজুল ইসলাম", "Riazul Islam"),
    course: pick(locale, "AI Prompt Engineering মাস্টারক্লাস", "AI Prompt Engineering Masterclass"),
    image: "/images/reviews/riajul.webp",
    text: pick(
      locale,
      "অফিসের রিপোর্ট আর ইমেইলের কাজে AI ব্যবহার শুরু করেছি। রোজকার কাজে সময় প্রায় অর্ধেক কমে গেছে, বাংলায় ব্যাখ্যা থাকায় বুঝতেও সমস্যা হয়নি।",
      "I started using AI for office reports and emails. It cut my daily work almost in half, and the Bangla explanations made it easy to follow.",
    ),
  },
  {
    name: pick(locale, "আমিনা খাতুন", "Amina Khatun"),
    course: pick(locale, "UI/UX ডিজাইন উইথ ফিগমা", "UI/UX Design with Figma"),
    image: "/images/reviews/ameena.webp",
    text: pick(
      locale,
      "শূন্য থেকে শুরু করে ফিগমায় পূর্ণাঙ্গ প্রজেক্ট বানানো শিখেছি। ইনস্ট্রাক্টরের ফিডব্যাক আর কমিউনিটির সাপোর্ট ছিল সবচেয়ে বড় পাওয়া।",
      "I started from zero and learned to build a complete project in Figma. The instructor's feedback and community support were the biggest win.",
    ),
  },
  {
    name: pick(locale, "সাইফুল হাসান", "Saiful Hasan"),
    course: pick(locale, "ফ্রিল্যান্সিং: Fiverr ও Upwork A-Z", "Freelancing: Fiverr & Upwork A-Z"),
    image: "/images/reviews/saiful.webp",
    text: pick(
      locale,
      "প্রোফাইল, গিগ আর প্রপোজাল — সব ধাপে ধাপে শেখানো হয়েছে। প্রথম ক্লায়েন্ট পাওয়ার পর বুঝেছি, গোছানো শেখাটা কতটা জরুরি।",
      "Profile, gigs and proposals — every step taught in order. After landing my first client I realised how much organised learning matters.",
    ),
  },
];

export function HomePage() {
  const { status } = useAuth();
  const { locale } = useLocale();
  const { currency, ready } = useDisplayCurrency();
  const { toggle } = useSaveCourse();
  const shelves = useQuery({
    queryKey: qk.featured(currency ?? ""),
    queryFn: () => api().catalog.featured(currency),
    enabled: ready && status !== "loading",
  });
  const shelfLoading = shelves.isPending;

  return (
    <FullWidth>
      <Hero />
      <ToolsStrip />

      <div className="mx-auto w-full max-w-[1280px] space-y-20 px-4 pb-24 pt-12 sm:px-6">
        {status === "signed-in" ? <ContinueLearning /> : null}

        <LearningPathsSection />

        <CourseRail
          title={pick(locale, "ফিচার্ড কোর্স", "Featured Courses")}
          lead={pick(
            locale,
            "রিয়েল-ওয়ার্ল্ড প্রজেক্ট ও ক্যারিয়ারের জন্য বাছাই করা সেরা কোর্সসমূহ।",
            "Handpicked by CrackNCode instructors for maximum real-world impact.",
          )}
          courses={shelves.data?.featured}
          loading={shelfLoading}
          href="/courses"
          hrefLabel={pick(locale, "সব কোর্স দেখুন", "Explore all courses")}
          onToggleSave={toggle}
          testId="rail-featured"
        />

        <CourseRail
          title={pick(locale, "জনপ্রিয় কোর্স", "Most Popular")}
          lead={pick(
            locale,
            "শিক্ষার্থীরা এখন সবচেয়ে বেশি যে স্কিলগুলো শিখছে।",
            "Trending skills taken by top aspiring engineers and developers.",
          )}
          courses={shelves.data?.popular}
          loading={shelfLoading}
          href={catalogHref({ sort: "popular" })}
          hrefLabel={pick(locale, "সব দেখুন", "See all")}
          onToggleSave={toggle}
          testId="rail-popular"
        />

        <Categories />

        <CourseRail
          title={pick(locale, "নতুন যুক্ত কোর্স", "Recently Added")}
          lead={pick(
            locale,
            "আপডেটেড কারিকুলাম ও আধুনিক টেকনোলজি।",
            "Fresh curriculum and updated technologies.",
          )}
          courses={shelves.data?.newest}
          loading={shelfLoading}
          href={catalogHref({ sort: "newest" })}
          hrefLabel={pick(locale, "সব দেখুন", "See all")}
          onToggleSave={toggle}
          testId="rail-new"
        />

        <CourseRail
          title={pick(locale, "ফ্রি লার্নিং মডিউল", "Free Learning Modules")}
          lead={pick(
            locale,
            "কোনো ফি ছাড়াই আজই কোডিং শুরু করুন।",
            "Kickstart your coding journey with zero upfront fees.",
          )}
          courses={shelves.data?.free}
          loading={shelfLoading}
          href={catalogHref({ price: "free" })}
          hrefLabel={pick(locale, "সব ফ্রি কোর্স", "All free courses")}
          onToggleSave={toggle}
          testId="rail-free"
        />

        {shelves.isError ? (
          <p className="text-[14px] text-muted-foreground">
            {pick(
              locale,
              "কোর্স তালিকা লোড করা যায়নি। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।",
              "The course list did not load. Refresh the page to try again.",
            )}
          </p>
        ) : null}

        <ReviewsSection />
        <HowItWorks />
      </div>
    </FullWidth>
  );
}

function Hero() {
  const router = useRouter();
  const { locale } = useLocale();
  const { data: meta } = useAcademyMeta();
  const [q, setQ] = useState("");

  return (
    <section className="hairline-grid relative overflow-hidden border-b border-ink/20 bg-background py-14 sm:py-20">
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6">
        <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="min-w-0 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-ground-2 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-primary">
              <span className="h-2 w-2 rounded-full bg-primary" />
              <span>
                {pick(
                  locale,
                  "সহজ বাংলায় কোডিং ও টেক স্কিল একাডেমি",
                  "Modern Technology & Practical Skills Academy",
                )}
              </span>
            </div>

            <h1 className="font-display text-[38px] font-extrabold leading-[1.08] tracking-[-0.025em] text-foreground sm:text-[52px] lg:text-[60px]">
              {pick(locale, "রিয়েল প্রজেক্ট বানিয়ে ", "Build Skills That Move Your ")}
              <span className="text-primary">
                {pick(locale, "টেক ক্যারিয়ার গড়ুন", "Career Forward")}
              </span>
              .
            </h1>

            <p className="max-w-xl text-[16px] leading-relaxed text-muted-foreground">
              {pick(
                locale,
                "বাংলায় প্রোগ্রামিং, ওয়েব ডেভেলপমেন্ট, AI ও ফ্রিল্যান্সিং শেখার সম্পূর্ণ প্ল্যাটফর্ম। প্রজেক্ট-বেসড কোর্স, মেন্টর ফিডব্যাক ও ভেরিফায়েড সার্টিফিকেটসহ।",
                "Learn practical skills from industry-focused courses designed to help you build real projects, grow your career, and unlock new opportunities.",
              )}
            </p>

            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                router.push(catalogHref({ q: q.trim() || undefined }));
              }}
              className="relative max-w-lg"
            >
              <Search
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={pick(
                  locale,
                  "আজ কোন স্কিল শিখতে চান? (যেমন: React, AI, Python)",
                  "What tech skill do you want to learn today?",
                )}
                aria-label={pick(locale, "কোর্স খুঁজুন", "Search courses")}
                className="h-13 rounded-full border-[1.5px] border-ink bg-card pl-12 pr-28 text-[15px] focus:border-primary"
                data-testid="home-search"
              />
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-primary px-5 py-2 font-display text-xs font-bold text-white transition-opacity hover:opacity-90"
              >
                {pick(locale, "খুঁজুন", "Search")}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                asChild
                size="lg"
                className="rounded-full bg-primary px-6 font-semibold text-white hover:bg-primary/90"
                data-testid="home-browse"
              >
                <Link href="/courses">
                  {pick(locale, "সব কোর্স দেখুন", "Explore Courses")}
                  <ArrowRight className="ml-1.5 size-4" />
                </Link>
              </Button>
              {meta?.subscriptions ? (
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="rounded-full border-[1.5px] border-ink font-semibold"
                  data-testid="home-plans"
                >
                  <Link href="/plans">{pick(locale, "মেম্বারশিপ প্ল্যান", "Membership Plans")}</Link>
                </Button>
              ) : (
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="rounded-full border-[1.5px] border-ink font-semibold"
                >
                  <Link href="/signup">{pick(locale, "ফ্রি শুরু করুন", "Start Learning Free")}</Link>
                </Button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground/80">
                <CheckCircle2 className="size-4 shrink-0 text-primary" />
                <span>{pick(locale, "প্রজেক্ট-বেসড শেখা", "Project-based code")}</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground/80">
                <ShieldCheck className="size-4 shrink-0 text-primary" />
                <span>{pick(locale, "ভেরিফায়েড সার্টিফিকেট", "Verified Certificates")}</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground/80">
                <Award className="size-4 shrink-0 text-primary" />
                <span>{pick(locale, "bKash ও Nagad সাপোর্ট", "bKash & Nagad Ready")}</span>
              </div>
            </div>
          </div>

          <div className="relative">
            <div className="cn-card overflow-hidden rounded-3xl bg-card p-3">
              <img
                src="/images/hero-collage.webp"
                alt={pick(locale, "CrackNCode Academy লার্নিং এক্সপেরিয়েন্স", "CrackNCode Academy learning experience")}
                className="h-auto w-full rounded-2xl object-cover"
              />
              <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#090E16] px-4 py-3 text-[#FFF5F5]">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-widest text-[#ED002B]">
                    {pick(locale, "লাইভ ও রেকর্ডেড", "Live & Recorded")}
                  </p>
                  <p className="text-sm font-semibold">
                    {pick(locale, "রিয়েল প্রজেক্ট + কোড রিভিউ", "Real Projects + Code Review")}
                  </p>
                </div>
                <span className="rounded-full bg-[#ED002B] px-3 py-1 font-mono text-xs font-bold text-white">
                  BDT ৳
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ToolsStrip() {
  return (
    <div
      className="overflow-hidden border-b border-ink/20 bg-ground-2 py-5"
      aria-label="Technologies covered"
    >
      <div className="ticker-track items-center" data-testid="tools-ticker">
        {[0, 1].map((dup) => (
          <div
            key={dup}
            aria-hidden={dup === 1 || undefined}
            className="flex shrink-0 items-center gap-8 pr-8 sm:gap-12 sm:pr-12"
          >
            {TOOLS.map((tool, idx) => (
              <span
                key={`${dup}-${tool}`}
                className="inline-flex shrink-0 items-center gap-8 whitespace-nowrap font-mono text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:gap-12"
              >
                <span
                  className="tech-float-item"
                  style={{ animationDelay: `${(idx * 0.28).toFixed(2)}s` }}
                >
                  {tool}
                </span>
                <span className="size-1 rounded-full bg-muted-foreground/40" aria-hidden />
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function LearningPathsSection() {
  const { locale } = useLocale();
  const items = LEARNING_PATHS(locale);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-bold uppercase tracking-widest text-primary">
            {pick(locale, "লার্নিং পাথ", "Learning Paths")}
          </p>
          <h2 className="font-display text-[26px] font-bold tracking-tight sm:text-[32px]">
            {pick(locale, "আপনার লক্ষ্য অনুযায়ী ট্র্যাক বেছে নিন", "Pick a track that matches your goal")}
          </h2>
        </div>
        <Link href="/courses" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
          {pick(locale, "সব ট্র্যাক দেখুন", "View all tracks")} <ArrowRight className="size-4" />
        </Link>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="cn-card group flex flex-col justify-between rounded-2xl bg-card p-6"
          >
            <div className="space-y-4">
              <img
                src={item.icon}
                alt={item.title}
                className="size-12 rounded-xl border border-ink/15 bg-ground-2 object-cover p-1.5"
              />
              <div>
                <h3 className="font-display text-lg font-bold text-foreground group-hover:text-primary">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.text}</p>
              </div>
            </div>
            <span className="mt-5 inline-flex items-center gap-1 font-mono text-xs font-bold uppercase tracking-wider text-primary">
              {pick(locale, "শুরু করুন", "Explore")} <ArrowRight className="size-3.5" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function ContinueLearning() {
  const { locale } = useLocale();
  const q = useQuery({
    queryKey: [...qk.myLearning("in_progress"), "home"],
    queryFn: () => api().my.learning({ status: "in_progress", limit: 4 }),
    meta: { silent: true },
  });
  if (q.isError) return null;
  const items = q.data?.items.filter((e) => e.active) ?? [];
  if (q.data && items.length === 0) return null;

  return (
    <section className="animate-rise" aria-labelledby="continue-title" data-testid="continue-learning">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 id="continue-title" className="font-display text-[24px] font-bold tracking-[-0.02em] sm:text-[28px]">
            {pick(locale, "শেখা চালিয়ে যান", "Continue Learning")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {pick(locale, "যেখান থেকে শেষ করেছিলেন সেখান থেকেই শুরু করুন", "Pick up right where you left off")}
          </p>
        </div>
        <Link href="/my-learning" className="inline-flex items-center gap-1 text-[14px] font-semibold text-primary hover:underline">
          {pick(locale, "আমার ড্যাশবোর্ড", "My Dashboard")} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      <RailTrack>
        {q.isPending
          ? Array.from({ length: 4 }, (_, i) => (
              <RailCell key={i} index={i}>
                <div className="overflow-hidden rounded-2xl border-[1.5px] border-ink/20 bg-card" aria-hidden>
                  <div className="aspect-[16/7] animate-shimmer bg-muted" />
                  <div className="space-y-2 p-4">
                    <Skeleton className="h-4 w-4/5" />
                    <Skeleton className="h-1.5 w-full" />
                  </div>
                </div>
              </RailCell>
            ))
          : items.map((e, i) => (
              <RailCell key={e.enrollmentId} index={i}>
                <ResumeCard entry={e} />
              </RailCell>
            ))}
      </RailTrack>
    </section>
  );
}

function ResumeCard({ entry }: { entry: LearningEntry }) {
  const c = entry.course;
  const { locale } = useLocale();
  return (
    <Link
      href={learnHref(c.slug, entry.resumeItem?.id)}
      className="cn-card group flex h-full flex-col overflow-hidden rounded-2xl bg-card focus-visible:ring-2 focus-visible:ring-ring"
      data-testid="resume-card"
    >
      <CourseCover src={c.coverUrl} title={c.title} seed={c.slug} size="sm" className="aspect-[16/7]" />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 font-display text-[16px] font-semibold leading-snug">{c.title}</h3>
        {entry.resumeItem ? (
          <p className="line-clamp-1 text-[13px] text-muted-foreground">
            {pick(locale, "পরবর্তী:", "Next:")} {entry.resumeItem.title}
          </p>
        ) : null}
        <ProgressLine className="mt-auto pt-1" percent={entry.progressPercent} completed={entry.completedItems} total={entry.totalItems} showEmpty />
      </div>
    </Link>
  );
}

function Categories() {
  const { locale } = useLocale();
  const q = useQuery({ queryKey: qk.categories, queryFn: () => api().catalog.categories(), staleTime: 5 * 60_000, meta: { silent: true } });
  const cats = (q.data ?? []).filter((c) => c.courseCount > 0);
  if (!cats.length) return null;

  return (
    <section
      className="dot-grid animate-rise rounded-3xl border-[1.5px] border-ink bg-ground-2/70 p-8"
      aria-labelledby="categories-title"
      data-testid="home-categories"
    >
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 id="categories-title" className="font-display text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">
            {pick(locale, "ক্যাটাগরি অনুযায়ী কোর্স খুঁজুন", "Browse by Domain & Category")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {pick(locale, "আপনার পছন্দের বিষয় অনুযায়ী কোর্স বেছে নিন", "Find specialized curriculum crafted for your career track")}
          </p>
        </div>
        <Link href="/courses" className="hidden items-center gap-1 text-sm font-semibold text-primary hover:underline sm:inline-flex">
          {pick(locale, "সব ক্যাটাগরি", "All categories")} <ArrowRight className="size-4" />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {cats.map((c) => (
          <Link
            key={c.id}
            href={catalogHref({ category: c.slug })}
            className="cn-card group flex items-center justify-between rounded-xl bg-card p-4"
          >
            <div>
              <p className="font-display text-[15px] font-semibold text-foreground transition-colors group-hover:text-primary">
                {c.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {c.courseCount} {pick(locale, "টি কোর্স", c.courseCount === 1 ? "course" : "courses")}
              </p>
            </div>
            <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
          </Link>
        ))}
      </div>
    </section>
  );
}

function ReviewsSection() {
  const { locale } = useLocale();
  const reviews = REVIEWS(locale);

  return (
    <section className="animate-rise space-y-8">
      <div className="max-w-2xl space-y-2">
        <p className="font-mono text-xs font-bold uppercase tracking-widest text-primary">
          {pick(locale, "শিক্ষার্থীদের মতামত", "Student Stories")}
        </p>
        <h2 className="font-display text-[26px] font-bold sm:text-[32px]">
          {pick(locale, "যারা শিখেছেন তাদের অভিজ্ঞতা", "What our learners say")}
        </h2>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {reviews.map((r) => (
          <div key={r.name} className="cn-card flex flex-col justify-between rounded-2xl bg-card p-6">
            <p className="text-sm leading-relaxed text-foreground/90">“{r.text}”</p>
            <div className="mt-6 flex items-center gap-3 border-t border-border pt-4">
              <img
                src={r.image}
                alt={r.name}
                className="size-10 rounded-full border border-ink/20 object-cover"
              />
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-foreground">{r.name}</p>
                <p className="truncate text-xs text-muted-foreground">{r.course}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  const { locale } = useLocale();
  const steps = [
    {
      title: pick(locale, "ট্র্যাক বেছে নিন", "Choose Your Track"),
      body: pick(
        locale,
        "আপনার লক্ষ্য অনুযায়ী কোর্স বা বান্ডেল সিলেক্ট করুন।",
        "Select a focused course or comprehensive bundle aligned with your target role.",
      ),
    },
    {
      title: pick(locale, "প্রজেক্ট করে শিখুন", "Learn by Building"),
      body: pick(
        locale,
        "ভিডিও লেসন, কোড ওয়াকথ্রু আর নোটস দেখে প্র্যাকটিস করুন।",
        "Follow bite-sized video lessons, hands-on code walk-throughs, and interactive notes.",
      ),
    },
    {
      title: pick(locale, "কুইজ ও অ্যাসাইনমেন্ট", "Quizzes & Projects"),
      body: pick(
        locale,
        "প্রতিটি মডিউলে কুইজ ও রিয়েল কোড অ্যাসাইনমেন্ট সাবমিট করুন।",
        "Reinforce key concepts with section quizzes and submit real code assignments.",
      ),
    },
    {
      title: pick(locale, "ভেরিফায়েড সার্টিফিকেট", "Certified Recognition"),
      body: pick(
        locale,
        "কোর্স শেষে সিভি ও লিংকডইনে শেয়ারযোগ্য সার্টিফিকেট পান।",
        "Receive an official CrackNCode certificate that demonstrates verified competence.",
      ),
    },
  ];

  return (
    <section aria-labelledby="how-title" className="animate-rise border-t border-ink/20 pt-12" data-testid="home-how">
      <div className="mb-8">
        <h2 id="how-title" className="font-display text-[24px] font-bold tracking-tight sm:text-[28px]">
          {pick(locale, "কীভাবে শিখবেন?", "How CrackNCode Works")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {pick(locale, "শুরু থেকে জব-রেডি হতে ৪টি সহজ ধাপ", "From beginner to job-ready builder in 4 simple stages")}
        </p>
      </div>
      <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.title} className="cn-card space-y-2.5 rounded-2xl bg-card p-5">
            <span className="inline-flex size-7 items-center justify-center rounded-full bg-primary font-mono text-xs font-bold text-white">
              {i + 1}
            </span>
            <h3 className="font-display text-[17px] font-bold tracking-tight">{s.title}</h3>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">{s.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
