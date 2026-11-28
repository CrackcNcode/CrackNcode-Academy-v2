"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Code2,
  Compass,
  GraduationCap,
  Laptop,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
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
import { useAcademyMeta } from "@/lib/meta";
import { qk } from "@/lib/query-keys";
import { CourseRail, RailCell, RailTrack } from "./course-rail";

export function HomePage() {
  const { status } = useAuth();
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
      <div className="mx-auto w-full max-w-[1200px] space-y-20 px-4 pb-24 pt-6 sm:px-6">
        {status === "signed-in" ? <ContinueLearning /> : null}

        <CourseRail
          title="Featured Courses"
          lead="Handpicked by CrackNCode instructors for maximum real-world impact."
          courses={shelves.data?.featured}
          loading={shelfLoading}
          href="/courses"
          hrefLabel="Explore all courses"
          onToggleSave={toggle}
          testId="rail-featured"
        />

        <CourseRail
          title="Most Popular"
          lead="Trending skills taken by top aspiring engineers and developers."
          courses={shelves.data?.popular}
          loading={shelfLoading}
          href={catalogHref({ sort: "popular" })}
          onToggleSave={toggle}
          testId="rail-popular"
        />

        <Categories />

        <CourseRail
          title="Recently Added"
          lead="Fresh curriculum and updated technologies."
          courses={shelves.data?.newest}
          loading={shelfLoading}
          href={catalogHref({ sort: "newest" })}
          onToggleSave={toggle}
          testId="rail-new"
        />

        <CourseRail
          title="Free Learning Modules"
          lead="Kickstart your coding journey with zero upfront fees."
          courses={shelves.data?.free}
          loading={shelfLoading}
          href={catalogHref({ price: "free" })}
          onToggleSave={toggle}
          testId="rail-free"
        />

        {shelves.isError ? (
          <p className="text-[14px] text-muted-foreground">The course list did not load. Refresh the page to try again.</p>
        ) : null}

        <EcosystemFeatures />
        <HowItWorks />
      </div>
    </FullWidth>
  );
}

function Hero() {
  const router = useRouter();
  const { data: meta } = useAcademyMeta();
  const [q, setQ] = useState("");

  return (
    <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-ground-2 via-background to-background py-16 sm:py-20 lg:py-24">
      {/* Subtle brand glow in the background */}
      <div className="pointer-events-none absolute -left-40 top-0 size-96 rounded-full bg-primary/5 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute right-0 top-1/3 size-96 rounded-full bg-brand-blue/5 blur-3xl" aria-hidden />

      <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
        <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="min-w-0 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary-soft px-3.5 py-1 text-xs font-semibold text-primary">
              <Sparkles className="size-3.5" />
              <span>Modern Technology & Practical Skills Academy</span>
            </div>

            <h1 className="font-display text-[42px] font-bold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-[54px] lg:text-[62px]">
              Build Skills That Move Your <span className="text-primary">Career Forward</span>.
            </h1>

            <p className="max-w-xl text-[16.5px] leading-relaxed text-muted-foreground">
              Learn practical skills from industry-focused courses designed to help you build real projects, grow your career, and unlock new opportunities.
            </p>

            <div className="pt-2">
              <form
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  router.push(catalogHref({ q: q.trim() || undefined }));
                }}
                className="relative max-w-lg"
              >
                <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <Input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="What tech skill do you want to learn today?"
                  aria-label="Search courses"
                  className="h-14 rounded-xl border-border bg-card pl-12 pr-28 text-[15.5px] shadow-sm focus:border-primary focus:ring-2 focus:ring-primary/20"
                  data-testid="home-search"
                />
                <button
                  type="submit"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-primary px-4 py-2 font-display text-xs font-semibold text-white transition-opacity hover:opacity-90"
                >
                  Search
                </button>
              </form>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button asChild size="lg" className="bg-primary text-white hover:bg-primary/90" data-testid="home-browse">
                <Link href="/courses">
                  Explore Courses <ArrowRight className="size-4 ml-1" />
                </Link>
              </Button>
              {meta?.subscriptions ? (
                <Button asChild size="lg" variant="outline" data-testid="home-plans">
                  <Link href="/plans">Membership Plans</Link>
                </Button>
              ) : (
                <Button asChild size="lg" variant="outline">
                  <Link href="/signup">Start Learning Free</Link>
                </Button>
              )}
            </div>

            {/* Quick credibility bullet points */}
            <div className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-3">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <CheckCircle2 className="size-4 text-primary shrink-0" />
                <span>Project-based code</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <ShieldCheck className="size-4 text-primary shrink-0" />
                <span>Verified Certificates</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Award className="size-4 text-primary shrink-0" />
                <span>Industry Ready</span>
              </div>
            </div>
          </div>

          {/* Right hero visual: sleek feature card grid */}
          <div className="relative">
            <div className="rounded-2xl border border-border bg-card p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary font-bold">
                    <Code2 className="size-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-[15px] font-bold">CrackNCode Tracks</h3>
                    <p className="text-xs text-muted-foreground">Practical engineering roadmaps</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Active
                </span>
              </div>

              <div className="space-y-3">
                <div className="group flex items-center justify-between rounded-xl border border-border/80 bg-ground-2/60 p-3.5 transition-colors hover:border-primary/40 hover:bg-card">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-blue-500/10 text-brand-blue">
                      <Laptop className="size-4" />
                    </div>
                    <div>
                      <p className="text-[13.5px] font-semibold">Full-Stack Web & API Development</p>
                      <p className="text-[12px] text-muted-foreground">React, Next.js, Node.js, PostgreSQL</p>
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
                </div>

                <div className="group flex items-center justify-between rounded-xl border border-border/80 bg-ground-2/60 p-3.5 transition-colors hover:border-primary/40 hover:bg-card">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Rocket className="size-4" />
                    </div>
                    <div>
                      <p className="text-[13.5px] font-semibold">Mobile App Development</p>
                      <p className="text-[12px] text-muted-foreground">Flutter, React Native, Cross-Platform</p>
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
                </div>

                <div className="group flex items-center justify-between rounded-xl border border-border/80 bg-ground-2/60 p-3.5 transition-colors hover:border-primary/40 hover:bg-card">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600">
                      <GraduationCap className="size-4" />
                    </div>
                    <div>
                      <p className="text-[13.5px] font-semibold">AI, Machine Learning & Python</p>
                      <p className="text-[12px] text-muted-foreground">Data Automation, LLMs & AI Agents</p>
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
                </div>
              </div>

              <div className="rounded-xl bg-ground-2 p-3 text-center">
                <p className="text-xs text-muted-foreground">
                  🇧🇩 Local payment support enabled for students in Bangladesh
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ContinueLearning() {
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
            Continue Learning
          </h2>
          <p className="text-sm text-muted-foreground">Pick up right where you left off</p>
        </div>
        <Link href="/my-learning" className="inline-flex items-center gap-1 text-[14px] font-semibold text-primary hover:underline">
          My Dashboard <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
      <RailTrack>
        {q.isPending
          ? Array.from({ length: 4 }, (_, i) => (
              <RailCell key={i} index={i}>
                <div className="overflow-hidden rounded-card bg-card shadow-card" aria-hidden>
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
  return (
    <Link
      href={learnHref(c.slug, entry.resumeItem?.id)}
      className="group flex h-full flex-col overflow-hidden rounded-card bg-card shadow-card transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring"
      data-testid="resume-card"
    >
      <CourseCover src={c.coverUrl} title={c.title} seed={c.slug} size="sm" className="aspect-[16/7]" />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 font-display text-[16px] font-semibold leading-snug">{c.title}</h3>
        {entry.resumeItem ? <p className="line-clamp-1 text-[13px] text-muted-foreground">Next: {entry.resumeItem.title}</p> : null}
        <ProgressLine className="mt-auto pt-1" percent={entry.progressPercent} completed={entry.completedItems} total={entry.totalItems} showEmpty />
      </div>
    </Link>
  );
}

function Categories() {
  const q = useQuery({ queryKey: qk.categories, queryFn: () => api().catalog.categories(), staleTime: 5 * 60_000, meta: { silent: true } });
  const cats = (q.data ?? []).filter((c) => c.courseCount > 0);
  if (!cats.length) return null;
  return (
    <section className="animate-rise rounded-2xl border border-border bg-card/50 p-8" aria-labelledby="categories-title" data-testid="home-categories">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 id="categories-title" className="font-display text-[22px] font-bold tracking-tight text-foreground sm:text-[26px]">
            Browse by Domain & Category
          </h2>
          <p className="text-sm text-muted-foreground">Find specialized curriculum crafted for your career track</p>
        </div>
        <Link href="/courses" className="hidden text-sm font-semibold text-primary hover:underline sm:inline-flex items-center gap-1">
          All categories <ArrowRight className="size-4" />
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {cats.map((c) => (
          <Link
            key={c.id}
            href={catalogHref({ category: c.slug })}
            className="group flex items-center justify-between rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/40 hover:shadow-md"
          >
            <div>
              <p className="font-display text-[15px] font-semibold text-foreground group-hover:text-primary transition-colors">
                {c.name}
              </p>
              <p className="text-xs text-muted-foreground">{c.courseCount} {c.courseCount === 1 ? "course" : "courses"}</p>
            </div>
            <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
          </Link>
        ))}
      </div>
    </section>
  );
}

function EcosystemFeatures() {
  const features = [
    {
      icon: Code2,
      title: "Real-World Code",
      desc: "No shallow tutorials. Build complete, portfolio-ready full stack applications, databases, and microservices.",
    },
    {
      icon: Users,
      title: "Instructor Review",
      desc: "Submit your assignments and projects to get detailed rubric-based grading and constructive feedback.",
    },
    {
      icon: Award,
      title: "Verifiable Certificates",
      desc: "Earn tamper-proof certificates with unique verification links you can showcase on LinkedIn and CVs.",
    },
    {
      icon: Sparkles,
      title: "Curated Roadmaps",
      desc: "Clear step-by-step pathways designed for college graduates, career-switchers, and working professionals.",
    },
  ];

  return (
    <section className="animate-rise space-y-8">
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <h2 className="font-display text-[26px] font-bold sm:text-[32px]">Why Learn at CrackNCode Academy?</h2>
        <p className="text-sm sm:text-base text-muted-foreground">
          Built specifically for learners who want practical competence, engineering discipline, and tangible career outcomes.
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((f) => (
          <div key={f.title} className="rounded-xl border border-border bg-card p-6 shadow-sm space-y-3">
            <div className="flex size-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <f.icon className="size-5" />
            </div>
            <h3 className="font-display text-[17px] font-bold">{f.title}</h3>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">{f.desc}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  { title: "Choose Your Track", body: "Select a focused course or comprehensive bundle aligned with your target role and goals." },
  { title: "Learn by Building", body: "Follow bite-sized video lessons, hands-on code walk-throughs, and interactive notes." },
  { title: "Quizzes & Projects", body: "Reinforce key concepts with section quizzes and submit real code assignments for grading." },
  { title: "Certified Recognition", body: "Receive an official CrackNCode certificate that demonstrates verified competence." },
];

function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="animate-rise border-t border-border pt-12" data-testid="home-how">
      <div className="mb-8">
        <h2 id="how-title" className="font-display text-[24px] font-bold tracking-tight sm:text-[28px]">
          How CrackNCode Works
        </h2>
        <p className="text-sm text-muted-foreground">From beginner to job-ready builder in 4 simple stages</p>
      </div>
      <ol className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="rounded-xl border border-border bg-card p-5 space-y-2">
            <span className="inline-flex items-center justify-center size-7 rounded-full bg-primary-soft font-display text-xs font-bold text-primary">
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
