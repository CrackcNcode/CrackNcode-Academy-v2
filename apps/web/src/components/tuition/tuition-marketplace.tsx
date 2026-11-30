"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PublicTuitionPostDto, TuitionTeachingMode } from "@open-lms/types";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  GraduationCap,
  Home,
  Layers,
  MapPin,
  Monitor,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  NativeSelect,
  Skeleton,
  Textarea,
  toast,
} from "@open-lms/ui";
import { Page } from "@/components/shell/layouts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import {
  ACADEMIC_LEVELS,
  APP_STATUS_META,
  DIVISIONS,
  GENDER_META,
  MODE_META,
  appStatusLabel,
  formatBdt,
  modeLabel,
} from "./tuition-i18n";

const PAGE_LIMIT = 9;

export function TuitionMarketplace() {
  const { locale } = useLocale();
  const { user } = useAuth();
  const qc = useQueryClient();

  // Shared hero + filter state
  const [subject, setSubject] = useState("");
  const [academicLevel, setAcademicLevel] = useState("");
  const [location, setLocation] = useState("");
  const [division, setDivision] = useState("");
  const [mode, setMode] = useState<TuitionTeachingMode | "">("");
  const [budgetMin, setBudgetMin] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [experience, setExperience] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  const [tutorPage, setTutorPage] = useState(0);
  const [jobPage, setJobPage] = useState(0);
  const [selectedJob, setSelectedJob] = useState<PublicTuitionPostDto | null>(null);

  // Apply modal state
  const [applyMessage, setApplyMessage] = useState("");
  const [applyExperience, setApplyExperience] = useState("");
  const [applyFee, setApplyFee] = useState("");
  const [applyAvailability, setApplyAvailability] = useState("");

  const tutorFilter = {
    subject: subject.trim() || undefined,
    academicLevel: academicLevel || undefined,
    district: location.trim() || undefined,
    division: division || undefined,
    mode: mode || undefined,
    budgetMin: budgetMin ? Number(budgetMin) : undefined,
    budgetMax: budgetMax ? Number(budgetMax) : undefined,
    experience: experience.trim() || undefined,
    verifiedOnly: verifiedOnly || undefined,
    limit: PAGE_LIMIT,
    offset: tutorPage * PAGE_LIMIT,
  };

  const postFilter = {
    subject: subject.trim() || undefined,
    academicLevel: academicLevel || undefined,
    district: location.trim() || undefined,
    division: division || undefined,
    mode: mode || undefined,
    budgetMin: budgetMin ? Number(budgetMin) : undefined,
    budgetMax: budgetMax ? Number(budgetMax) : undefined,
    limit: PAGE_LIMIT,
    offset: jobPage * PAGE_LIMIT,
  };

  const tutorsQ = useQuery({
    queryKey: qk.tuition.tutors(tutorFilter),
    queryFn: () => api().tuition.tutors(tutorFilter),
  });

  const postsQ = useQuery({
    queryKey: qk.tuition.posts(postFilter),
    queryFn: () => api().tuition.posts(postFilter),
  });

  const myTutorQ = useQuery({
    queryKey: qk.tuition.myTutorProfile,
    queryFn: () => api().tuition.myTutorProfile(),
    enabled: Boolean(user),
  });

  const applyMut = useMutation({
    mutationFn: (postId: string) =>
      api().tuition.apply(postId, {
        message: applyMessage.trim(),
        experience: applyExperience.trim(),
        expectedFee: applyFee ? Number(applyFee) : null,
        availability: applyAvailability.trim(),
      }),
    onSuccess: () => {
      toast.success(
        pick(locale, "টিউশন আবেদন সফলভাবে পাঠানো হয়েছে!", "Tuition application submitted!"),
      );
      setSelectedJob(null);
      setApplyMessage("");
      setApplyExperience("");
      setApplyFee("");
      setApplyAvailability("");
      void qc.invalidateQueries({ queryKey: ["tuition"] });
    },
    onError: (err) => {
      toast.error(errorMessage(err, locale));
    },
  });

  function clearFilters() {
    setSubject("");
    setAcademicLevel("");
    setLocation("");
    setDivision("");
    setMode("");
    setBudgetMin("");
    setBudgetMax("");
    setExperience("");
    setVerifiedOnly(false);
    setTutorPage(0);
    setJobPage(0);
  }

  const tutors = tutorsQ.data?.items ?? [];
  const tutorTotal = tutorsQ.data?.total ?? 0;
  const jobs = postsQ.data?.items ?? [];
  const jobTotal = postsQ.data?.total ?? 0;
  const isApprovedTutor = Boolean(myTutorQ.data && myTutorQ.data.status === "ACTIVE");

  return (
    <Page className="space-y-14 pb-16">
      {/* Section A: Hero + Search */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-10 lg:p-12">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#F20D18]/25 bg-[#F20D18]/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#F20D18]">
              <GraduationCap className="size-3.5" />
              {pick(locale, "CrackNCode টিউশন মার্কেটপ্লেস", "CrackNCode Tuition Marketplace")}
            </span>
            <h1 className="mt-4 font-display text-[30px] font-bold leading-[1.15] tracking-tight text-foreground sm:text-[40px] xl:text-[44px]">
              {pick(
                locale,
                "আপনার শিক্ষার লক্ষ্যের জন্য সঠিক টিউটর খুঁজে নিন",
                "Find the Right Tutor for Your Learning Goals",
              )}
            </h1>
            <p className="mt-3.5 max-w-xl text-[15.5px] leading-relaxed text-muted-foreground sm:text-[16.5px]">
              {pick(
                locale,
                "ব্যক্তিগত অনলাইন এবং অফলাইন শিক্ষার জন্য যোগ্য ও যাচাইকৃত টিউটরদের সাথে যুক্ত হোন।",
                "Connect with qualified tutors for personalized online and offline learning.",
              )}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button
                asChild
                size="lg"
                className="rounded-full bg-[#F20D18] px-6 font-semibold text-white hover:bg-[#d80b15]"
              >
                <a href="#tutors">
                  {pick(locale, "টিউটর খুঁজুন", "Find a Tutor")}
                  <ArrowRight className="ml-2 size-4" />
                </a>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="rounded-full px-6 font-semibold"
              >
                <Link href="/tuition/post">
                  <Plus className="mr-1.5 size-4" />
                  {pick(locale, "টিউশন পোস্ট করুন", "Post a Tuition")}
                </Link>
              </Button>
              <Button asChild variant="ghost" size="lg" className="rounded-full font-semibold">
                <Link href="/tuition/my-tuition">
                  {pick(locale, "আমার টিউশন", "My Tuition")}
                </Link>
              </Button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative aspect-[2/1] w-full overflow-hidden rounded-2xl">
              <Image
                src="/images/tuition-hero.webp"
                alt={pick(
                  locale,
                  "অনলাইন ও অফলাইন টিউশনে টিউটর ও শিক্ষার্থী",
                  "Tutor and student learning together in online and offline tuition",
                )}
                width={1024}
                height={512}
                priority
                className="h-full w-full object-cover object-[58%_35%]"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-0 hidden w-20 bg-gradient-to-r from-card via-card/60 to-transparent lg:block"
              />
            </div>
          </div>
        </div>

        {/* Clean Hero Search Interface */}
        <div className="mt-8 rounded-2xl border border-border bg-[#F4F5F8] p-4 dark:bg-muted/40">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setTutorPage(0);
                  setJobPage(0);
                }}
                placeholder={pick(locale, "বিষয় (যেমন: গণিত, পদার্থ)", "Subject (e.g. Math, Physics)")}
                className="h-11 bg-card pl-9"
              />
            </div>

            <NativeSelect
              value={academicLevel}
              onChange={(e) => {
                setAcademicLevel(e.target.value);
                setTutorPage(0);
                setJobPage(0);
              }}
              className="h-11 bg-card"
              aria-label={pick(locale, "শ্রেণি / স্তর", "Class / Academic Level")}
            >
              <option value="">{pick(locale, "সব শ্রেণি / স্তর", "All Classes / Levels")}</option>
              {ACADEMIC_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </NativeSelect>

            <div className="relative">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setTutorPage(0);
                  setJobPage(0);
                }}
                placeholder={pick(locale, "এলাকা / জেলা (যেমন: ঢাকা)", "Location (e.g. Dhaka, Uttara)")}
                className="h-11 bg-card pl-9"
              />
            </div>

            <NativeSelect
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as TuitionTeachingMode | "");
                setTutorPage(0);
                setJobPage(0);
              }}
              className="h-11 bg-card"
              aria-label={pick(locale, "শিক্ষাদান মাধ্যম", "Teaching Mode")}
            >
              <option value="">{pick(locale, "সব মাধ্যম (অনলাইন/অফলাইন)", "All Modes (Online / Offline)")}</option>
              <option value="ONLINE">{modeLabel("ONLINE", locale)}</option>
              <option value="OFFLINE">{modeLabel("OFFLINE", locale)}</option>
              <option value="HYBRID">{modeLabel("HYBRID", locale)}</option>
            </NativeSelect>

            <Button
              type="button"
              onClick={() => {
                document.getElementById("tutors")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="h-11 w-full rounded-xl bg-[#0865EE] font-semibold text-white hover:bg-[#0756cc]"
            >
              {pick(locale, "খুঁজুন", "Search")}
            </Button>
          </div>
        </div>
      </section>

      {/* Section B: Tuition Categories */}
      <section className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          {(
            [
              {
                modeKey: "ONLINE" as const,
                icon: Monitor,
                title: pick(locale, "অনলাইন টিউশন", "Online Tuition"),
                desc: pick(
                  locale,
                  "দেশের যেকোনো প্রান্ত থেকে লাইভ ইন্টারঅ্যাক্টিভ ক্লাসে অভিজ্ঞ টিউটরের সাথে শিখুন।",
                  "Learn from anywhere with live interactive sessions, screen sharing, and digital whiteboards.",
                ),
                tone: "bg-[#0865EE]/10 text-[#0865EE]",
              },
              {
                modeKey: "OFFLINE" as const,
                icon: Home,
                title: pick(locale, "অফলাইন / হোম টিউশন", "Offline / Home Tuition"),
                desc: pick(
                  locale,
                  "আপনার বাসায় বা নির্ধারিত এলাকায় সরাসরি এক-একজন করে মনোযোগসহ পড়াশোনা।",
                  "Personalized in-person tutoring at your home or preferred neighborhood location.",
                ),
                tone: "bg-[#F20D18]/10 text-[#F20D18]",
              },
              {
                modeKey: "HYBRID" as const,
                icon: Layers,
                title: pick(locale, "হাইব্রিড টিউশন", "Hybrid Tuition"),
                desc: pick(
                  locale,
                  "প্রয়োজন অনুযায়ী অনলাইন এবং সরাসরি ক্লাসের নমনীয় সমন্বয়।",
                  "Combine in-person sessions with flexible online follow-ups and exam prep.",
                ),
                tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
              },
            ] as const
          ).map((cat) => {
            const Icon = cat.icon;
            const active = mode === cat.modeKey;
            return (
              <button
                key={cat.modeKey}
                type="button"
                onClick={() => {
                  setMode(active ? "" : cat.modeKey);
                  setTutorPage(0);
                  setJobPage(0);
                }}
                className={`rounded-2xl border p-6 text-left transition ${
                  active
                    ? "border-[#F20D18] bg-card shadow-md"
                    : "border-border bg-card shadow-sm hover:border-[#0865EE]/40"
                }`}
              >
                <span className={`inline-flex size-11 items-center justify-center rounded-xl ${cat.tone}`}>
                  <Icon className="size-5" />
                </span>
                <h2 className="mt-4 font-display text-lg font-semibold text-foreground">
                  {cat.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{cat.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section C: Find Tutors */}
      <section id="tutors" className="scroll-mt-24 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
              {pick(locale, "যোগ্য টিউটর খুঁজুন", "Find Tutors")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {pick(
                locale,
                "অনুমোদিত ও যাচাইকৃত CrackNCode টিউটরদের প্রোফাইল দেখুন।",
                "Browse real approved CrackNCode Academy tutors by subject, level, mode, and budget.",
              )}
            </p>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
            {pick(locale, "ফিল্টার রিসেট", "Reset Filters")}
          </Button>
        </div>

        {/* Detailed Filters */}
        <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
          <NativeSelect
            value={division}
            onChange={(e) => {
              setDivision(e.target.value);
              setTutorPage(0);
              setJobPage(0);
            }}
            aria-label={pick(locale, "বিভাগ", "Division")}
          >
            <option value="">{pick(locale, "সব বিভাগ", "All Divisions")}</option>
            {DIVISIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </NativeSelect>

          <Input
            type="number"
            min={0}
            value={budgetMin}
            onChange={(e) => {
              setBudgetMin(e.target.value);
              setTutorPage(0);
              setJobPage(0);
            }}
            placeholder={pick(locale, "সর্বনিম্ন বাজেট (BDT)", "Min Budget (BDT)")}
          />

          <Input
            type="number"
            min={0}
            value={budgetMax}
            onChange={(e) => {
              setBudgetMax(e.target.value);
              setTutorPage(0);
              setJobPage(0);
            }}
            placeholder={pick(locale, "সর্বোচ্চ বাজেট (BDT)", "Max Budget (BDT)")}
          />

          <Input
            value={experience}
            onChange={(e) => {
              setExperience(e.target.value);
              setTutorPage(0);
            }}
            placeholder={pick(locale, "অভিজ্ঞতা (যেমন: 2 বছর)", "Experience (e.g. 2 years)")}
          />

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => {
                setVerifiedOnly(e.target.checked);
                setTutorPage(0);
              }}
              className="size-4 accent-[#F20D18]"
            />
            <span>{pick(locale, "শুধু যাচাইকৃত টিউটর", "Verified Tutors Only")}</span>
          </label>
        </div>

        {tutorsQ.isLoading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-64 w-full rounded-2xl" />
            ))}
          </div>
        ) : tutors.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
            <GraduationCap className="mx-auto size-10 text-muted-foreground" />
            <h3 className="mt-3 font-semibold text-foreground">
              {pick(locale, "এই মুহূর্তে কোনো টিউটর পাওয়া যায়নি", "No matching tutors found")}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              {pick(
                locale,
                "ফিল্টার পরিবর্তন করে দেখুন অথবা আপনার টিউশন প্রয়োজন পোস্ট করুন।",
                "Try adjusting your filters or post a tuition request so qualified tutors can apply.",
              )}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Button type="button" variant="outline" onClick={clearFilters}>
                {pick(locale, "সব ফিল্টার মুছুন", "Clear Filters")}
              </Button>
              <Button asChild className="bg-[#F20D18] text-white hover:bg-[#d80b15]">
                <Link href="/tuition/post">
                  {pick(locale, "টিউশন পোস্ট করুন", "Post a Tuition")}
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {tutors.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Avatar
                          src={t.user.avatarUrl}
                          name={t.user.displayName}
                          size="lg"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h3 className="truncate font-semibold text-foreground">
                              {t.user.displayName}
                            </h3>
                            {t.isVerified && (
                              <BadgeCheck
                                className="size-4 shrink-0 text-[#0865EE]"
                                aria-label={pick(locale, "যাচাইকৃত টিউটর", "Verified Tutor")}
                              />
                            )}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {t.qualification ?? t.user.headline ?? pick(locale, "অনুমোদিত টিউটর", "Approved Tutor")}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${MODE_META[t.teachingMode].badgeCls}`}
                      >
                        {modeLabel(t.teachingMode, locale)}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2 text-xs text-muted-foreground">
                      <div className="flex items-start gap-2">
                        <BookOpen className="mt-0.5 size-3.5 shrink-0 text-[#F20D18]" />
                        <span className="text-foreground">
                          {t.subjects.length > 0 ? t.subjects.join(", ") : "—"}
                        </span>
                      </div>
                      {t.experienceYears && (
                        <div className="flex items-center gap-2">
                          <Briefcase className="size-3.5 shrink-0 text-[#0865EE]" />
                          <span>{t.experienceYears}</span>
                        </div>
                      )}
                      {(t.district || t.division || t.locations.length > 0) && (
                        <div className="flex items-center gap-2">
                          <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">
                            {[t.district, t.division, ...t.locations].filter(Boolean).join(", ")}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
                    <div className="text-sm font-bold text-[#F20D18]">
                      {t.expectedFeeMin
                        ? `${formatBdt(t.expectedFeeMin, locale)}${t.expectedFeeMax ? ` – ${formatBdt(t.expectedFeeMax, locale)}` : ""}`
                        : t.expectedRate ?? pick(locale, "আলোচনা সাপেক্ষ", "Negotiable")}
                    </div>
                    <Button asChild size="sm" variant="outline" className="rounded-xl">
                      <Link href={`/tuition/tutors/${t.id}`}>
                        {pick(locale, "প্রোফাইল দেখুন", "View Profile")}
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {tutorTotal > PAGE_LIMIT && (
              <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
                <span>
                  {pick(locale, "মোট টিউটর:", "Total tutors:")} {tutorTotal}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={tutorPage === 0}
                    onClick={() => setTutorPage((p) => Math.max(0, p - 1))}
                  >
                    {pick(locale, "পূর্ববর্তী", "Previous")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={(tutorPage + 1) * PAGE_LIMIT >= tutorTotal}
                    onClick={() => setTutorPage((p) => p + 1)}
                  >
                    {pick(locale, "পরবর্তী", "Next")}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Section D: Recent Tuition Jobs */}
      <section id="jobs" className="scroll-mt-24 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
              {pick(locale, "সাম্প্রতিক টিউশন জব", "Recent Tuition Jobs")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {pick(
                locale,
                "অভিভাবক ও শিক্ষার্থীদের পোস্ট করা প্রকৃত টিউশন অনুরোধসমূহ।",
                "Real tuition requests posted by guardians and students.",
              )}
            </p>
          </div>
          <Button asChild className="rounded-xl bg-[#F20D18] text-white hover:bg-[#d80b15]">
            <Link href="/tuition/post">
              <Plus className="mr-1.5 size-4" />
              {pick(locale, "টিউশন পোস্ট করুন", "Post a Tuition")}
            </Link>
          </Button>
        </div>

        {postsQ.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-44 w-full rounded-2xl" />
            ))}
          </div>
        ) : jobs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
            <Briefcase className="mx-auto size-10 text-muted-foreground" />
            <h3 className="mt-3 font-semibold text-foreground">
              {pick(locale, "এই মুহূর্তে কোনো খোলা টিউশন পোস্ট নেই", "No open tuition jobs right now")}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              {pick(
                locale,
                "আপনার টিউশন প্রয়োজন পোস্ট করুন যাতে অনুমোদিত টিউটররা আবেদন করতে পারেন।",
                "Post a tuition requirement so approved tutors can apply directly.",
              )}
            </p>
            <Button asChild className="mt-5 rounded-xl bg-[#F20D18] text-white hover:bg-[#d80b15]">
              <Link href="/tuition/post">
                {pick(locale, "টিউশন পোস্ট করুন", "Post a Tuition")}
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              {jobs.map((job) => (
                <div
                  key={job.id}
                  className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:shadow-md"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                          {job.postCode}
                        </span>
                        <h3 className="mt-0.5 font-display text-lg font-semibold text-foreground">
                          {job.title}
                        </h3>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${MODE_META[job.teachingMode].badgeCls}`}
                      >
                        {modeLabel(job.teachingMode, locale)}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <Badge tone="neutral">{job.academicLevel}</Badge>
                      {job.subjects.map((sub) => (
                        <Badge key={sub} tone="primary">
                          {sub}
                        </Badge>
                      ))}
                      {job.hasApplied && job.myApplicationStatus && (
                        <Badge tone={APP_STATUS_META[job.myApplicationStatus].tone}>
                          {appStatusLabel(job.myApplicationStatus, locale)}
                        </Badge>
                      )}
                    </div>

                    <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                      {(job.area || job.district || job.division) && (
                        <div className="flex items-center gap-2">
                          <MapPin className="size-3.5 shrink-0" />
                          <span>
                            {[job.area, job.district, job.division].filter(Boolean).join(", ")}
                          </span>
                        </div>
                      )}
                      {job.qualificationReq && (
                        <div className="flex items-center gap-2">
                          <UserCheck className="size-3.5 shrink-0" />
                          <span>{job.qualificationReq}</span>
                        </div>
                      )}
                      <div className="flex items-center gap-4">
                        {job.teachingDays && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="size-3.5" />
                            {job.teachingDays}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" />
                          {new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
                            dateStyle: "medium",
                          }).format(new Date(job.createdAt))}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
                    <div className="text-sm font-bold text-[#F20D18]">
                      {job.monthlyBudget
                        ? `${formatBdt(job.monthlyBudget, locale)} / ${pick(locale, "মাস", "month")}`
                        : pick(locale, "আলোচনা সাপেক্ষ", "Negotiable")}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setSelectedJob(job)}
                      className="rounded-xl bg-[#0865EE] text-white hover:bg-[#0756cc]"
                    >
                      {job.hasApplied
                        ? pick(locale, "বিস্তারিত দেখুন", "View Details")
                        : pick(locale, "বিস্তারিত ও আবেদন", "View Details / Apply")}
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {jobTotal > PAGE_LIMIT && (
              <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
                <span>
                  {pick(locale, "মোট টিউশন:", "Total jobs:")} {jobTotal}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={jobPage === 0}
                    onClick={() => setJobPage((p) => Math.max(0, p - 1))}
                  >
                    {pick(locale, "পূর্ববর্তী", "Previous")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={(jobPage + 1) * PAGE_LIMIT >= jobTotal}
                    onClick={() => setJobPage((p) => p + 1)}
                  >
                    {pick(locale, "পরবর্তী", "Next")}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Section E: How It Works */}
      <section className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-10">
        <div className="mb-6">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#F20D18]">
            <Sparkles className="size-3.5" />
            {pick(locale, "কিভাবে কাজ করে", "How It Works")}
          </span>
          <h2 className="mt-1 font-display text-2xl font-bold text-foreground">
            {pick(locale, "৪টি সহজ ধাপে শুরু করুন", "Start in 4 Simple Steps")}
          </h2>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "01",
              title: pick(locale, "টিউটর খুঁজুন বা পোস্ট করুন", "Find a Tutor or Post a Tuition"),
              desc: pick(
                locale,
                "বিষয়, শ্রেণি ও মাধ্যম অনুযায়ী খুঁজুন অথবা আপনার টিউশন প্রয়োজন পোস্ট করুন।",
                "Search verified tutors or post your tuition requirement.",
              ),
            },
            {
              step: "02",
              title: pick(locale, "সঠিক মানুষের সাথে যুক্ত হোন", "Connect with the Right Person"),
              desc: pick(
                locale,
                "টিউটরদের আবেদন, অভিজ্ঞতা এবং ফি পর্যালোচনা করে সেরা জনকে বাছাই করুন।",
                "Review applications, qualifications, and expected fees.",
              ),
            },
            {
              step: "03",
              title: pick(locale, "টিউশন নিশ্চিত করুন", "Confirm the Tuition"),
              desc: pick(
                locale,
                "সাপ্তাহিক দিন, সময় ও বাজেট চূড়ান্ত করে আবেদন গ্রহণ করুন।",
                "Finalize schedule, mode, and monthly budget.",
              ),
            },
            {
              step: "04",
              title: pick(locale, "শেখা শুরু করুন", "Start Learning"),
              desc: pick(
                locale,
                "অনলাইন বা অফলাইনে নিয়মিত ক্লাসের মাধ্যমে লক্ষ্যে এগিয়ে যান।",
                "Begin structured online or offline sessions.",
              ),
            },
          ].map((s) => (
            <div key={s.step} className="rounded-2xl border border-border bg-muted/20 p-5">
              <span className="inline-flex size-8 items-center justify-center rounded-lg bg-[#F20D18]/10 font-mono text-xs font-bold text-[#F20D18]">
                {s.step}
              </span>
              <h3 className="mt-3 font-semibold text-foreground">{s.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Job Details & Tutor Apply Dialog */}
      <Dialog
        open={Boolean(selectedJob)}
        onOpenChange={(open) => {
          if (!open) setSelectedJob(null);
        }}
      >
        <DialogContent className="max-w-lg">
          {selectedJob && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-muted-foreground">
                    {selectedJob.postCode}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${MODE_META[selectedJob.teachingMode].badgeCls}`}
                  >
                    {modeLabel(selectedJob.teachingMode, locale)}
                  </span>
                </div>
                <DialogTitle className="mt-1">{selectedJob.title}</DialogTitle>
                <DialogDescription>
                  {selectedJob.academicLevel} · {selectedJob.subjects.join(", ")}
                </DialogDescription>
              </DialogHeader>

              <DialogBody className="space-y-4 text-sm">
                <div className="grid gap-2 rounded-xl border border-border bg-muted/30 p-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-muted-foreground">{pick(locale, "বাজেট:", "Budget:")}</span>{" "}
                    <span className="font-semibold">
                      {selectedJob.monthlyBudget
                        ? formatBdt(selectedJob.monthlyBudget, locale)
                        : pick(locale, "আলোচনা সাপেক্ষ", "Negotiable")}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">{pick(locale, "পছন্দের টিউটর:", "Preferred:")}</span>{" "}
                    <span className="font-semibold">
                      {pick(
                        locale,
                        GENDER_META[selectedJob.preferredGender].bn,
                        GENDER_META[selectedJob.preferredGender].en,
                      )}
                    </span>
                  </div>
                  {(selectedJob.area || selectedJob.district) && (
                    <div className="sm:col-span-2">
                      <span className="text-muted-foreground">{pick(locale, "অবস্থান:", "Location:")}</span>{" "}
                      <span className="font-semibold">
                        {[selectedJob.area, selectedJob.district, selectedJob.division]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </div>
                  )}
                  {selectedJob.teachingDays && (
                    <div>
                      <span className="text-muted-foreground">{pick(locale, "দিন:", "Days:")}</span>{" "}
                      <span className="font-semibold">{selectedJob.teachingDays}</span>
                    </div>
                  )}
                  {selectedJob.preferredTime && (
                    <div>
                      <span className="text-muted-foreground">{pick(locale, "সময়:", "Time:")}</span>{" "}
                      <span className="font-semibold">{selectedJob.preferredTime}</span>
                    </div>
                  )}
                </div>

                {selectedJob.instructions && (
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                    {selectedJob.instructions}
                  </p>
                )}

                {selectedJob.isOwner ? (
                  <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                    {pick(
                      locale,
                      "এটি আপনার নিজের টিউশন পোস্ট। আবেদন দেখতে আমার টিউশন পেজে যান।",
                      "This is your tuition post. Manage applications in My Tuition.",
                    )}
                  </div>
                ) : selectedJob.hasApplied ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="size-4 shrink-0" />
                    <span>
                      {pick(
                        locale,
                        "আপনি ইতিমধ্যে এই টিউশনে আবেদন করেছেন।",
                        "You have already applied to this tuition post.",
                      )}
                    </span>
                  </div>
                ) : !user ? (
                  <div className="rounded-xl border border-border bg-muted/30 p-4 text-center text-xs">
                    <p className="text-muted-foreground">
                      {pick(
                        locale,
                        "আবেদন করতে অনুগ্রহ করে আপনার টিউটর অ্যাকাউন্টে সাইন ইন করুন।",
                        "Sign in with your approved tutor account to apply.",
                      )}
                    </p>
                    <Button asChild size="sm" className="mt-3 bg-[#F20D18] text-white hover:bg-[#d80b15]">
                      <Link href="/login?next=/tuition">
                        {pick(locale, "সাইন ইন করুন", "Sign In")}
                      </Link>
                    </Button>
                  </div>
                ) : !isApprovedTutor ? (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs">
                    <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
                      <ShieldCheck className="size-4" />
                      {pick(locale, "অনুমোদিত টিউটর প্রোফাইল প্রয়োজন", "Approved Tutor Profile Required")}
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {pick(
                        locale,
                        "টিউশন পোস্টে আবেদন করতে প্রথমে টিমে যোগ দিন থেকে টিউটর হিসেবে আবেদন অনুমোদন নিন।",
                        "Only approved CrackNCode tutors can apply to tuition posts. Apply via Join Our Team.",
                      )}
                    </p>
                    <Button asChild size="sm" variant="outline" className="mt-3">
                      <Link href="/join-our-team/apply?type=TUTOR">
                        {pick(locale, "টিউটর হিসেবে আবেদন করুন", "Apply as a Tutor")}
                      </Link>
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3 border-t border-border pt-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {pick(locale, "টিউটর আবেদন ফর্ম", "Submit Tutor Application")}
                    </h4>
                    <Textarea
                      rows={3}
                      value={applyMessage}
                      onChange={(e) => setApplyMessage(e.target.value)}
                      placeholder={pick(
                        locale,
                        "কেন আপনি এই টিউশনের জন্য উপযুক্ত তা লিখুন (কমপক্ষে ১০ অক্ষর)...",
                        "Explain why you are a great fit (min 10 characters)...",
                      )}
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input
                        value={applyExperience}
                        onChange={(e) => setApplyExperience(e.target.value)}
                        placeholder={pick(locale, "প্রাসঙ্গিক অভিজ্ঞতা", "Relevant experience")}
                      />
                      <Input
                        type="number"
                        min={0}
                        value={applyFee}
                        onChange={(e) => setApplyFee(e.target.value)}
                        placeholder={pick(locale, "প্রত্যাশিত ফি (BDT)", "Expected fee (BDT)")}
                      />
                    </div>
                    <Input
                      value={applyAvailability}
                      onChange={(e) => setApplyAvailability(e.target.value)}
                      placeholder={pick(locale, "সময়সূচি / প্রাপ্যতা (যেমন: শনি-বুধ সন্ধ্যা)", "Availability (e.g. Sat-Wed evenings)")}
                    />
                  </div>
                )}
              </DialogBody>

              <DialogFooter>
                <Button variant="outline" onClick={() => setSelectedJob(null)}>
                  {pick(locale, "বন্ধ করুন", "Close")}
                </Button>
                {user && isApprovedTutor && !selectedJob.isOwner && !selectedJob.hasApplied && (
                  <Button
                    type="button"
                    disabled={
                      applyMut.isPending ||
                      applyMessage.trim().length < 10 ||
                      !applyExperience.trim() ||
                      !applyAvailability.trim()
                    }
                    onClick={() => applyMut.mutate(selectedJob.id)}
                    className="bg-[#F20D18] text-white hover:bg-[#d80b15]"
                  >
                    <Send className="mr-1.5 size-4" />
                    {applyMut.isPending
                      ? pick(locale, "পাঠানো হচ্ছে...", "Submitting...")
                      : pick(locale, "আবেদন জমা দিন", "Submit Application")}
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Page>
  );
}
