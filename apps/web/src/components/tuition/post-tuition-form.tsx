"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import type { PreferredTutorGender, TuitionTeachingMode } from "@open-lms/types";
import { ArrowLeft, CheckCircle2, Lock, Send } from "lucide-react";
import {
  Button,
  Field,
  Input,
  NativeSelect,
  Textarea,
  toast,
} from "@open-lms/ui";
import { Page } from "@/components/shell/layouts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";
import { ACADEMIC_LEVELS, DIVISIONS, GENDER_META, modeLabel } from "./tuition-i18n";

export function PostTuitionForm() {
  const { locale } = useLocale();
  const { user, status } = useAuth();
  const router = useRouter();

  const [guardianName, setGuardianName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [title, setTitle] = useState("");
  const [academicLevel, setAcademicLevel] = useState<string>(ACADEMIC_LEVELS[2]);
  const [subjectsText, setSubjectsText] = useState("");
  const [teachingMode, setTeachingMode] = useState<TuitionTeachingMode>("ONLINE");
  const [division, setDivision] = useState("Dhaka");
  const [district, setDistrict] = useState("");
  const [area, setArea] = useState("");
  const [preferredGender, setPreferredGender] = useState<PreferredTutorGender>("ANY");
  const [qualificationReq, setQualificationReq] = useState("");
  const [teachingDays, setTeachingDays] = useState("");
  const [preferredTime, setPreferredTime] = useState("");
  const [monthlyBudget, setMonthlyBudget] = useState("");
  const [instructions, setInstructions] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setGuardianName((prev) => prev || user.displayName || "");
      setContactEmail((prev) => prev || user.email || "");
    }
  }, [user]);

  const submitMut = useMutation({
    mutationFn: () =>
      api().tuition.createPost({
        guardianName: guardianName.trim(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim() || null,
        title: title.trim(),
        academicLevel: academicLevel.trim(),
        subjects: subjectsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        teachingMode,
        division: teachingMode === "ONLINE" ? null : division || null,
        district: teachingMode === "ONLINE" ? null : district.trim() || null,
        area: teachingMode === "ONLINE" ? null : area.trim() || null,
        preferredGender,
        qualificationReq: qualificationReq.trim() || null,
        teachingDays: teachingDays.trim() || null,
        preferredTime: preferredTime.trim() || null,
        monthlyBudget: monthlyBudget ? Number(monthlyBudget) : null,
        instructions: instructions.trim() || null,
      }),
    onSuccess: () => {
      toast.success(
        pick(
          locale,
          "আপনার টিউশন পোস্ট প্রকাশিত হয়েছে!",
          "Your tuition request has been posted!",
        ),
      );
      router.push("/tuition/my-tuition");
    },
    onError: (err) => {
      const msg = errorMessage(err, locale);
      setFormError(msg);
      toast.error(msg);
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const subjects = subjectsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (!guardianName.trim() || !contactPhone.trim() || !title.trim() || subjects.length === 0) {
      setFormError(
        pick(
          locale,
          "অনুগ্রহ করে নাম, ফোন, শিরোনাম এবং অন্তত একটি বিষয় লিখুন।",
          "Please fill in guardian name, contact phone, title, and at least one subject.",
        ),
      );
      return;
    }

    if (teachingMode === "OFFLINE" && !district.trim() && !area.trim()) {
      setFormError(
        pick(
          locale,
          "অফলাইন টিউশনের জন্য জেলা অথবা এলাকা উল্লেখ করা আবশ্যক।",
          "District or area is required for Offline tuition.",
        ),
      );
      return;
    }

    submitMut.mutate();
  }

  if (status === "loading") {
    return (
      <Page className="py-16 text-center text-sm text-muted-foreground">
        {pick(locale, "লোড হচ্ছে...", "Loading...")}
      </Page>
    );
  }

  if (!user) {
    return (
      <Page className="py-14">
        <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#F20D18]/10 text-[#F20D18]">
            <Lock className="size-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold">
            {pick(locale, "সাইন ইন প্রয়োজন", "Sign in required")}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {pick(
              locale,
              "টিউশন পোস্ট করতে এবং আপনার ব্যক্তিগত যোগাযোগের তথ্য সুরক্ষিত রাখতে সাইন ইন করুন।",
              "Sign in to post a tuition request and keep your contact details protected.",
            )}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild className="bg-[#F20D18] text-white hover:bg-[#d80b15]">
              <Link href="/login?next=/tuition/post">
                {pick(locale, "সাইন ইন করুন", "Sign In")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/tuition">{pick(locale, "ফিরে যান", "Back")}</Link>
            </Button>
          </div>
        </div>
      </Page>
    );
  }

  return (
    <Page className="pb-16">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-foreground sm:text-3xl">
              {pick(locale, "টিউশন পোস্ট করুন", "Post a Tuition Request")}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {pick(
                locale,
                "আপনার ব্যক্তিগত ফোন ও ইমেইল কখনোই প্রকাশ্যে দেখানো হবে না।",
                "Your personal phone and email are kept private and never exposed publicly.",
              )}
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/tuition">
              <ArrowLeft className="mr-1.5 size-4" />
              {pick(locale, "টিউশন পেজ", "Back to Tuition")}
            </Link>
          </Button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8"
        >
          {formError && (
            <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              {formError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field htmlFor="post-guardian" label={pick(locale, "শিক্ষার্থী / অভিভাবকের নাম *", "Student / Guardian Name *")}>
              <Input
                id="post-guardian"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                required
              />
            </Field>
            <Field htmlFor="post-phone" label={pick(locale, "যোগাযোগের ফোন নম্বর *", "Contact Phone *")}>
              <Input
                id="post-phone"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+8801XXXXXXXXX"
                required
              />
            </Field>
            <Field htmlFor="post-email" label={pick(locale, "যোগাযোগের ইমেইল (ঐচ্ছিক)", "Contact Email (optional)")}>
              <Input
                id="post-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
              />
            </Field>
            <Field htmlFor="post-title" label={pick(locale, "টিউশনের শিরোনাম *", "Tuition Title *")}>
              <Input
                id="post-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={pick(
                  locale,
                  "যেমন: এইচএসসি পদার্থ ও গণিত টিউটর প্রয়োজন",
                  "e.g. Need HSC Physics & Math Tutor",
                )}
                required
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field htmlFor="post-level" label={pick(locale, "শ্রেণি / একাডেমিক স্তর *", "Class / Academic Level *")}>
              <NativeSelect
                id="post-level"
                value={academicLevel}
                onChange={(e) => setAcademicLevel(e.target.value)}
              >
                {ACADEMIC_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field htmlFor="post-subjects" label={pick(locale, "বিষয়সমূহ (কমা দিয়ে লিখুন) *", "Subject(s) (comma-separated) *")}>
              <Input
                id="post-subjects"
                value={subjectsText}
                onChange={(e) => setSubjectsText(e.target.value)}
                placeholder={pick(locale, "যেমন: গণিত, পদার্থবিজ্ঞান", "e.g. Mathematics, Physics")}
                required
              />
            </Field>
          </div>

          <div className="space-y-3">
            <label className="block text-sm font-medium text-foreground">
              {pick(locale, "শিক্ষাদান মাধ্যম *", "Teaching Mode *")}
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              {(["ONLINE", "OFFLINE", "HYBRID"] as TuitionTeachingMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTeachingMode(m)}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                    teachingMode === m
                      ? "border-[#F20D18] bg-[#F20D18]/10 text-[#F20D18]"
                      : "border-border hover:bg-muted"
                  }`}
                >
                  {teachingMode === m && <CheckCircle2 className="size-4" />}
                  {modeLabel(m, locale)}
                </button>
              ))}
            </div>
          </div>

          {teachingMode !== "ONLINE" && (
            <div className="grid gap-4 rounded-xl border border-border bg-muted/20 p-4 sm:grid-cols-3">
              <Field htmlFor="post-div" label={pick(locale, "বিভাগ", "Division")}>
                <NativeSelect id="post-div" value={division} onChange={(e) => setDivision(e.target.value)}>
                  {DIVISIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field
                htmlFor="post-dist"
                label={pick(
                  locale,
                  teachingMode === "OFFLINE" ? "জেলা *" : "জেলা (ঐচ্ছিক)",
                  teachingMode === "OFFLINE" ? "District *" : "District (optional)",
                )}
              >
                <Input
                  id="post-dist"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder={pick(locale, "যেমন: ঢাকা", "e.g. Dhaka")}
                  required={teachingMode === "OFFLINE"}
                />
              </Field>
              <Field
                htmlFor="post-area"
                label={pick(
                  locale,
                  teachingMode === "OFFLINE" ? "এলাকা / লোকেশন *" : "এলাকা (ঐচ্ছিক)",
                  teachingMode === "OFFLINE" ? "Area / Location *" : "Area (optional)",
                )}
              >
                <Input
                  id="post-area"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder={pick(locale, "যেমন: ধানমন্ডি / উত্তরা", "e.g. Dhanmondi / Uttara")}
                />
              </Field>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field htmlFor="post-gender" label={pick(locale, "পছন্দের টিউটর (ঐচ্ছিক)", "Preferred Tutor Gender (optional)")}>
              <NativeSelect
                id="post-gender"
                value={preferredGender}
                onChange={(e) => setPreferredGender(e.target.value as PreferredTutorGender)}
              >
                {(["ANY", "MALE", "FEMALE"] as PreferredTutorGender[]).map((g) => (
                  <option key={g} value={g}>
                    {pick(locale, GENDER_META[g].bn, GENDER_META[g].en)}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field htmlFor="post-budget" label={pick(locale, "মাসিক বাজেট (BDT)", "Monthly Budget (BDT)")}>
              <Input
                id="post-budget"
                type="number"
                min={0}
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                placeholder="8000"
              />
            </Field>
            <Field htmlFor="post-days" label={pick(locale, "সপ্তাহে কয়দিন", "Teaching Days")}>
              <Input
                id="post-days"
                value={teachingDays}
                onChange={(e) => setTeachingDays(e.target.value)}
                placeholder={pick(locale, "যেমন: সপ্তাহে ৪ দিন", "e.g. 4 days/week")}
              />
            </Field>
            <Field htmlFor="post-time" label={pick(locale, "পছন্দের সময়", "Preferred Time")}>
              <Input
                id="post-time"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                placeholder={pick(locale, "যেমন: সন্ধ্যা ৬টা – ৮টা", "e.g. Evening 6 PM – 8 PM")}
              />
            </Field>
          </div>

          <Field htmlFor="post-qual" label={pick(locale, "টিউটরের যোগ্যতা (ঐচ্ছিক)", "Tutor Qualification Requirements (optional)")}>
            <Input
              id="post-qual"
              value={qualificationReq}
              onChange={(e) => setQualificationReq(e.target.value)}
              placeholder={pick(
                locale,
                "যেমন: পাবলিক বিশ্ববিদ্যালয়ের শিক্ষার্থী বা স্নাতক",
                "e.g. Public university student/graduate in CSE or Math",
              )}
            />
          </Field>

          <Field htmlFor="post-instructions" label={pick(locale, "অতিরিক্ত নির্দেশনা", "Additional Instructions")}>
            <Textarea
              id="post-instructions"
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder={pick(
                locale,
                "শিক্ষার্থীর বর্তমান অবস্থা বা বিশেষ চাহিদা লিখুন...",
                "Share student background, exam timeline, or special preferences...",
              )}
            />
          </Field>

          <div className="flex justify-end gap-3 border-t border-border pt-4">
            <Button asChild type="button" variant="outline">
              <Link href="/tuition">{pick(locale, "বাতিল", "Cancel")}</Link>
            </Button>
            <Button
              type="submit"
              disabled={submitMut.isPending}
              className="bg-[#F20D18] text-white hover:bg-[#d80b15]"
            >
              <Send className="mr-1.5 size-4" />
              {submitMut.isPending
                ? pick(locale, "পোস্ট হচ্ছে...", "Posting...")
                : pick(locale, "টিউশন পোস্ট করুন", "Submit Tuition Post")}
            </Button>
          </div>
        </form>
      </div>
    </Page>
  );
}
