"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Lock,
  Megaphone,
  Rocket,
  Save,
  Send,
  Upload,
  Users,
  X,
} from "lucide-react";
import { uploadMedia } from "@open-lms/api-client";
import type { ApplicationDto, ApplicationType } from "@open-lms/types";
import { APPLICATION_TYPES } from "@open-lms/types";
import { Badge, Button, Checkbox, Field, Input, NativeSelect, Textarea, cn, toast } from "@open-lms/ui";
import { Page } from "@/components/shell/layouts";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { formatNumber, pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import { ROLE_META, roleLabel } from "./recruitment-i18n";

const DRAFT_STORAGE_KEY = "cn_join_team_draft";

interface UploadedDoc {
  fieldKey: string;
  mediaUploadId: string;
  fileName: string;
  sizeBytes: number;
}

interface StoredDraft {
  type: ApplicationType;
  fullName: string;
  email: string;
  phone: string;
  formData: Record<string, string | boolean>;
  documents: UploadedDoc[];
}

function parseTypeParam(raw: string | null): ApplicationType {
  if (raw && (APPLICATION_TYPES as readonly string[]).includes(raw.toUpperCase())) {
    return raw.toUpperCase() as ApplicationType;
  }
  return "TUTOR";
}

export function ApplicationFormPage() {
  return (
    <Suspense fallback={null}>
      <ApplicationFormInner />
    </Suspense>
  );
}

function ApplicationFormInner() {
  const params = useSearchParams();
  const { locale } = useLocale();
  const { user, status } = useAuth();
  const qc = useQueryClient();

  const initialType = parseTypeParam(params.get("type"));
  const [type, setType] = useState<ApplicationType>(initialType);
  const [step, setStep] = useState<"edit" | "review" | "done">("edit");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [formData, setFormData] = useState<Record<string, string | boolean>>({});
  const [documents, setDocuments] = useState<UploadedDoc[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submittedApp, setSubmittedApp] = useState<ApplicationDto | null>(null);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const hydratedRef = useRef(false);

  const cfgQ = useQuery({
    queryKey: qk.recruitment.config,
    queryFn: () => api().recruitment.config(),
    staleTime: 60_000,
  });
  const cfg = cfgQ.data;
  const typeCfg = cfg?.types[type];

  const myAppsQ = useQuery({
    queryKey: qk.recruitment.myApplications,
    queryFn: () => api().recruitment.myApplications(),
    enabled: status === "signed-in",
  });

  // Restore saved guest draft or server draft, and prefill user profile fields
  useEffect(() => {
    if (hydratedRef.current) return;
    try {
      const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredDraft;
        if (!params.get("type") && parsed.type) setType(parsed.type);
        if (parsed.fullName) setFullName(parsed.fullName);
        if (parsed.email) setEmail(parsed.email);
        if (parsed.phone) setPhone(parsed.phone);
        if (parsed.formData) setFormData(parsed.formData);
        if (Array.isArray(parsed.documents)) setDocuments(parsed.documents);
        hydratedRef.current = true;
        return;
      }
    } catch {
      // Ignore storage errors
    }
    if (user) {
      setFullName((v) => v || user.displayName || "");
      setEmail((v) => v || user.email || "");
      hydratedRef.current = true;
    }
  }, [user, params]);

  // Load existing server DRAFT for selected role if user has one
  useEffect(() => {
    if (!myAppsQ.data) return;
    const serverDraft = myAppsQ.data.find((a) => a.type === type && a.status === "DRAFT");
    if (serverDraft && !fullName && !phone) {
      setFullName(serverDraft.fullName);
      setEmail(serverDraft.email);
      setPhone(serverDraft.phone);
      const nextData: Record<string, string | boolean> = {};
      for (const [k, v] of Object.entries(serverDraft.formData)) {
        if (typeof v === "string" || typeof v === "boolean") nextData[k] = v;
      }
      setFormData(nextData);
      setDocuments(
        serverDraft.documents.map((d) => ({
          fieldKey: d.fieldKey,
          mediaUploadId: d.mediaUploadId,
          fileName: d.fileName,
          sizeBytes: d.sizeBytes,
        })),
      );
    }
  }, [myAppsQ.data, type, fullName, phone]);

  // Persist draft locally while editing so login/signup never loses entered values
  useEffect(() => {
    if (step === "done") return;
    try {
      const snapshot: StoredDraft = { type, fullName, email, phone, formData, documents };
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage errors
    }
  }, [type, fullName, email, phone, formData, documents, step]);

  const activeExisting = useMemo(
    () => myAppsQ.data?.find((a) => a.type === type && a.status !== "DRAFT" && a.status !== "REJECTED" && a.status !== "WITHDRAWN"),
    [myAppsQ.data, type],
  );

  const setVal = (key: string, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const str = (key: string) => (typeof formData[key] === "string" ? (formData[key] as string) : "");
  const bool = (key: string) => formData[key] === true;

  const isRequired = (key: string) => {
    if (key === "fullName" || key === "email" || key === "phone") return true;
    return typeCfg?.requiredFields?.includes(key) ?? false;
  };

  const validateForSubmit = (): boolean => {
    const errs: Record<string, string> = {};
    const reqMsg = pick(locale, "এই ঘরটি পূরণ করা আবশ্যক", "This field is required");

    if (!fullName.trim()) errs.fullName = reqMsg;
    if (!email.trim() || !email.includes("@")) errs.email = pick(locale, "বৈধ ইমেইল দিন", "Enter a valid email");
    if (phone.trim().length < 6) errs.phone = pick(locale, "বৈধ ফোন নম্বর দিন", "Enter a valid phone number");

    const requiredKeys = typeCfg?.requiredFields ?? [];
    for (const k of requiredKeys) {
      if (k === "fullName" || k === "email" || k === "phone") continue;
      const v = formData[k];
      if (typeof v === "boolean") {
        if (!v) errs[k] = pick(locale, "অবশ্যই সম্মতি প্রদান করতে হবে", "You must accept this requirement");
      } else if (!String(v ?? "").trim()) {
        errs[k] = reqMsg;
      }
    }

    if (type === "INSTRUCTOR") {
      if (!bool("acceptedGuidelines")) errs.acceptedGuidelines = pick(locale, "গাইডলাইনে সম্মতি দিন", "Required");
      if (!bool("acceptedReviewPolicy")) errs.acceptedReviewPolicy = pick(locale, "নীতিমালায় সম্মতি দিন", "Required");
      if (!bool("acceptedRevenueShare")) errs.acceptedRevenueShare = pick(locale, "রেভিনিউ শেয়ার নীতিতে সম্মতি দিন", "Required");
    }
    if (type === "AFFILIATE" && !bool("acceptedTerms")) {
      errs.acceptedTerms = pick(locale, "অ্যাফিলিয়েট শর্তাবলীতে সম্মতি দিন", "Required");
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.error({ title: pick(locale, "অনুগ্রহ করে চিহ্নিত ঘরগুলো পূরণ করুন", "Please complete all required fields") });
      return false;
    }
    return true;
  };

  const handleFileUpload = async (fieldKey: string, file: File | undefined) => {
    if (!file) return;
    if (status !== "signed-in") {
      toast.info({ title: pick(locale, "ফাইল আপলোড করতে প্রথমে সাইন ইন করুন", "Sign in to upload supporting documents") });
      return;
    }
    const maxBytes = cfg?.maxFileSizeBytes ?? 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      toast.error({
        title: pick(
          locale,
          `ফাইলের আকার সর্বোচ্চ ${formatNumber(Math.round(maxBytes / 1024 / 1024), "bn")} MB হতে পারবে`,
          `File exceeds maximum size of ${Math.round(maxBytes / 1024 / 1024)} MB`,
        ),
      });
      return;
    }
    if (cfg?.acceptedFileTypes?.length && file.type && !cfg.acceptedFileTypes.includes(file.type)) {
      toast.error({ title: pick(locale, "এই ফাইল ফরম্যাটটি সমর্থিত নয়", "This file type is not accepted") });
      return;
    }
    setUploadingField(fieldKey);
    try {
      const media = await uploadMedia(api().http, { purpose: "APPLICATION_DOC", file });
      setDocuments((prev) => [
        ...prev.filter((d) => d.fieldKey !== fieldKey),
        { fieldKey, mediaUploadId: media.id, fileName: file.name, sizeBytes: file.size },
      ]);
      toast.success({ title: pick(locale, "ফাইল আপলোড হয়েছে", "File uploaded") });
    } catch (e) {
      toast.error({ title: errorMessage(e, locale) });
    } finally {
      setUploadingField(null);
    }
  };

  const saveMut = useMutation({
    mutationFn: (saveAsDraft: boolean) =>
      api().recruitment.saveOrSubmit({
        type,
        fullName: fullName.trim() || user?.displayName || "Applicant",
        email: email.trim() || user?.email || "",
        phone: phone.trim() || "000000",
        formData,
        documents: documents.map((d) => ({ fieldKey: d.fieldKey, mediaUploadId: d.mediaUploadId })),
        saveAsDraft,
      }),
    onSuccess: (app, saveAsDraft) => {
      void qc.invalidateQueries({ queryKey: qk.recruitment.myApplications });
      if (saveAsDraft) {
        toast.success({ title: pick(locale, "খসড়া সংরক্ষিত হয়েছে", "Draft saved") });
      } else {
        try {
          sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // ignore
        }
        setSubmittedApp(app);
        setStep("done");
        toast.success({ title: pick(locale, "আবেদন সফলভাবে জমা হয়েছে", "Application submitted!") });
      }
    },
    onError: (e) => toast.error({ title: errorMessage(e, locale) }),
  });

  const roleCards: { type: ApplicationType; icon: typeof GraduationCap }[] = [
    { type: "TUTOR", icon: GraduationCap },
    { type: "INSTRUCTOR", icon: BookOpen },
    { type: "AFFILIATE", icon: Megaphone },
    { type: "CAMPUS_AMBASSADOR", icon: Users },
  ];

  const loginReturnUrl = `/join-our-team/apply?type=${type}`;
  const isOpen = cfg ? cfg.applicationsOpen && (typeCfg?.enabled ?? true) : true;
  const progressPercent = step === "done" ? 100 : step === "review" ? 85 : 45;

  if (step === "done" && submittedApp) {
    return (
      <Page width="reading" className="py-12">
        <div className="rounded-3xl border border-border bg-card p-8 text-center shadow-card sm:p-12" data-testid="application-confirmation">
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-success-soft text-success-soft-foreground">
            <CheckCircle2 className="size-8" />
          </div>
          <h1 className="mt-5 font-display text-[28px] font-bold tracking-tight">
            {pick(locale, "আবেদন সফলভাবে জমা হয়েছে!", "Application Submitted!")}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            {locale === "bn"
              ? typeCfg?.confirmationMessageBn || "আপনার আবেদন আমাদের টিমের কাছে পৌঁছেছে।"
              : typeCfg?.confirmationMessage || "Thank you for applying! Our team will review your application."}
          </p>
          <div className="mx-auto mt-6 inline-flex flex-col items-center rounded-2xl border border-border bg-muted/40 px-6 py-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {pick(locale, "আবেদন আইডি", "Application ID")}
            </span>
            <span className="mt-0.5 font-mono text-lg font-bold text-[#F20D18]" data-testid="application-code">
              {submittedApp.applicationCode}
            </span>
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg" className="bg-[#F20D18] text-white hover:bg-[#F20D18]/90">
              <Link href="/join-our-team/my-applications">
                {pick(locale, "আবেদনের অবস্থা দেখুন", "Track Application Status")}
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/join-our-team">{pick(locale, "টিম পেজে ফিরুন", "Back to Join Our Team")}</Link>
            </Button>
          </div>
        </div>
      </Page>
    );
  }

  return (
    <Page width="wide" className="py-8">
      <div className="grid gap-8 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
        {/* Left Sidebar: Benefits & Process */}
        <aside className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
            <h2 className="font-display text-[22px] font-bold">
              {pick(locale, "আমাদের ", "Join ")}
              <span className="text-[#F20D18]">{pick(locale, "টিমে যোগ দিন", "Our Team")}</span>
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {pick(
                locale,
                "শিক্ষাদান, কোর্স তৈরি, প্রচার বা ক্যাম্পাস নেতৃত্বের মাধ্যমে CrackNCode Academy-র সাথে যুক্ত হোন।",
                "Teach, create courses, promote learning, or represent us on your campus. Apply now and grow with our educational community.",
              )}
            </p>
            <ul className="mt-5 space-y-2.5 text-[13px] font-medium">
              {[
                pick(locale, "নমনীয় কাজের সুযোগ", "Flexible Opportunities"),
                pick(locale, "ক্যারিয়ার উন্নয়ন", "Grow Your Career"),
                pick(locale, "আয় ও স্বীকৃতি", "Earn & Get Recognition"),
                pick(locale, "লার্নিং কমিউনিটির অংশ হোন", "Be Part of a Learning Community"),
              ].map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <CheckCircle2 className="size-4 shrink-0 text-[#F20D18]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
            <h3 className="font-display text-[17px] font-bold">
              {pick(locale, "আবেদন প্রক্রিয়া", "Application Process")}
            </h3>
            <ol className="mt-4 space-y-4">
              {[
                {
                  icon: ClipboardCheck,
                  t: pick(locale, "আবেদন জমা দিন", "Submit Application"),
                  d: pick(locale, "ফর্ম পূরণ করে আপনার তথ্য দিন।", "Fill out the form and share your details."),
                },
                {
                  icon: FileText,
                  t: pick(locale, "পর্যালোচনা ও শর্টলিস্ট", "Review & Shortlist"),
                  d: pick(locale, "আমাদের টিম আবেদন যাচাই করবে।", "Our team will review your application."),
                },
                {
                  icon: Users,
                  t: pick(locale, "ইন্টারভিউ / ডেমো", "Interview / Demo (if needed)"),
                  d: pick(locale, "প্রয়োজনে সংক্ষিপ্ত ইন্টারভিউ বা ডেমো ক্লাস।", "A short interview or demo class may be conducted."),
                },
                {
                  icon: CheckCircle2,
                  t: pick(locale, "অনুমোদন পান", "Get Approval"),
                  d: pick(locale, "ইমেইল ও ড্যাশবোর্ডে ফলাফল পান।", "Receive your result via email & dashboard."),
                },
                {
                  icon: Rocket,
                  t: pick(locale, "যোগদান ও অনবোর্ডিং", "Join & Onboard"),
                  d: pick(locale, "প্রয়োজনীয় অ্যাক্সেস নিয়ে যাত্রা শুরু করুন।", "Get access, resources, and start your journey with us."),
                },
              ].map((s, idx) => {
                const Icon = s.icon;
                return (
                  <li key={s.t} className="flex items-start gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-[#F20D18]/30 bg-[#F20D18]/10 text-[#F20D18]">
                      <Icon className="size-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold leading-tight">
                        {formatNumber(idx + 1, locale)}. {s.t}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-muted-foreground">{s.d}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </aside>

        {/* Right Main Form */}
        <section className="rounded-2xl border border-border bg-card p-6 shadow-card sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-5">
            <div>
              <h1 className="font-display text-[24px] font-bold tracking-tight sm:text-[28px]">
                {pick(locale, "আবেদন ফর্ম", "Application Form")}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {locale === "bn"
                  ? typeCfg?.instructionsBn || "CrackNCode Academy-তে আবেদন করতে নিচের তথ্যগুলো পূরণ করুন।"
                  : typeCfg?.instructions || "Fill in the details below to apply for a role at CrackNCode Academy."}
              </p>
            </div>
            <span className="text-xs font-semibold text-[#F20D18]">
              * {pick(locale, "আবশ্যিক ঘর", "Required field")}
            </span>
          </div>

          {/* Progress indicator */}
          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-muted-foreground">
              <span>
                {step === "edit"
                  ? pick(locale, "ধাপ ১: তথ্য পূরণ", "Step 1: Application Details")
                  : pick(locale, "ধাপ ২: পর্যালোচনা ও জমা", "Step 2: Review & Submit")}
              </span>
              <span>{formatNumber(progressPercent, locale)}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-[#F20D18] transition-all duration-300" style={{ width: `${progressPercent}%` }} />
            </div>
          </div>

          {!isOpen ? (
            <div className="mt-6 rounded-xl border border-warning/40 bg-warning-soft p-4 text-sm text-warning-soft-foreground">
              {pick(locale, "দুঃখিত, এই ভূমিকার জন্য আবেদন গ্রহণ বর্তমানে বন্ধ রয়েছে।", "Applications for this role are currently closed.")}
            </div>
          ) : null}

          {activeExisting ? (
            <div className="mt-6 flex flex-col justify-between gap-3 rounded-xl border border-primary/30 bg-primary-soft/60 p-4 sm:flex-row sm:items-center" data-testid="duplicate-warning">
              <div className="text-sm">
                <p className="font-semibold text-foreground">
                  {pick(
                    locale,
                    `এই ভূমিকার জন্য আপনার ইতিমধ্যেই একটি সক্রিয় আবেদন (${activeExisting.applicationCode}) রয়েছে।`,
                    `You already have an active application (${activeExisting.applicationCode}) for this role.`,
                  )}
                </p>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/join-our-team/my-applications">
                  {pick(locale, "আবেদন দেখুন", "View Application")}
                </Link>
              </Button>
            </div>
          ) : null}

          {status === "signed-out" ? (
            <div className="mt-6 flex flex-col justify-between gap-3 rounded-xl border border-[#0865EE]/25 bg-[#0865EE]/5 p-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5 text-sm">
                <Lock className="mt-0.5 size-4 shrink-0 text-[#0865EE]" />
                <p className="text-muted-foreground">
                  {pick(
                    locale,
                    "আপনি ফর্মটি এখনই পূরণ করতে পারেন। জমা দেওয়ার জন্য সাইন ইন বা অ্যাকাউন্ট তৈরি করতে হবে — আপনার লেখা তথ্য সংরক্ষিত থাকবে।",
                    "You can fill out the form now. Sign in or create an account before submitting — your entered details are preserved.",
                  )}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/login?next=${encodeURIComponent(loginReturnUrl)}`}>{pick(locale, "সাইন ইন", "Sign in")}</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href={`/signup?next=${encodeURIComponent(loginReturnUrl)}`}>{pick(locale, "নিবন্ধন", "Sign up")}</Link>
                </Button>
              </div>
            </div>
          ) : null}

          {step === "review" ? (
            <div className="mt-6 space-y-6" data-testid="application-review-step">
              <div className="rounded-xl border border-border bg-muted/30 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold">
                    {pick(locale, "জমা দেওয়ার আগে তথ্য যাচাই করুন", "Review Your Application")}
                  </h2>
                  <Badge tone="primary">{roleLabel(type, locale)}</Badge>
                </div>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted-foreground">{pick(locale, "পূর্ণ নাম", "Full Name")}</dt>
                    <dd className="font-medium">{fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{pick(locale, "ইমেইল", "Email")}</dt>
                    <dd className="font-medium">{email}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{pick(locale, "ফোন নম্বর", "Phone")}</dt>
                    <dd className="font-medium">{phone}</dd>
                  </div>
                  {Object.entries(formData)
                    .filter(([, v]) => typeof v === "string" && v.trim())
                    .map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-xs text-muted-foreground capitalize">{k.replace(/([A-Z])/g, " $1")}</dt>
                        <dd className="whitespace-pre-line font-medium">{String(v)}</dd>
                      </div>
                    ))}
                </dl>
                {documents.length > 0 ? (
                  <div className="border-t border-border pt-3">
                    <p className="text-xs font-semibold text-muted-foreground">
                      {pick(locale, "সংযুক্ত ডকুমেন্টসমূহ", "Attached Documents")}
                    </p>
                    <ul className="mt-1.5 space-y-1 text-sm">
                      {documents.map((d) => (
                        <li key={d.mediaUploadId} className="flex items-center gap-2">
                          <FileText className="size-4 text-[#F20D18]" />
                          <span>{d.fileName}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button type="button" variant="outline" onClick={() => setStep("edit")}>
                  <ArrowLeft className="mr-1.5 size-4" />
                  {pick(locale, "তথ্য পরিবর্তন করুন", "Back to Edit")}
                </Button>
                {status === "signed-in" ? (
                  <Button
                    type="button"
                    size="lg"
                    loading={saveMut.isPending}
                    disabled={!isOpen || !!activeExisting}
                    onClick={() => saveMut.mutate(false)}
                    className="bg-[#F20D18] text-white hover:bg-[#F20D18]/90"
                    data-testid="confirm-submit-application"
                  >
                    <Send className="mr-1.5 size-4" />
                    {pick(locale, "আবেদন জমা দিন", "Confirm & Submit")}
                  </Button>
                ) : (
                  <Button asChild size="lg" className="bg-[#F20D18] text-white hover:bg-[#F20D18]/90">
                    <Link href={`/login?next=${encodeURIComponent(loginReturnUrl)}`}>
                      {pick(locale, "জমা দিতে সাইন ইন করুন", "Sign in to Submit")}
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <form
              className="mt-7 space-y-8"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (validateForSubmit()) setStep("review");
              }}
            >
              {/* 1. Role Selector */}
              <div>
                <p className="mb-3 flex items-center gap-2 text-sm font-bold">
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#F20D18] text-xs font-bold text-white">1</span>
                  {pick(locale, "আপনার ভূমিকা নির্বাচন করুন *", "Select Your Role *")}
                </p>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {roleCards.map((rc) => {
                    const Icon = rc.icon;
                    const meta = ROLE_META[rc.type];
                    const selected = type === rc.type;
                    const roleEnabled = cfg ? cfg.types[rc.type]?.enabled !== false : true;
                    return (
                      <button
                        key={rc.type}
                        type="button"
                        disabled={!roleEnabled}
                        onClick={() => {
                          setType(rc.type);
                          setFieldErrors({});
                        }}
                        data-testid={`select-role-${rc.type.toLowerCase()}`}
                        className={cn(
                          "flex flex-col items-start rounded-xl border p-3.5 text-left transition-all",
                          selected ? cn(meta.accentBorder, "bg-muted/30 ring-1 ring-current") : "border-border hover:border-foreground/30",
                          !roleEnabled && "opacity-50 cursor-not-allowed",
                        )}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className={cn("inline-flex size-8 items-center justify-center rounded-lg", meta.accentBg, meta.accentText)}>
                            <Icon className="size-4" />
                          </span>
                          <span className={cn("size-4 rounded-full border-2", selected ? "border-[#F20D18] bg-[#F20D18]" : "border-border")} />
                        </div>
                        <p className="mt-2.5 text-[13.5px] font-bold">{pick(locale, meta.bn, meta.en)}</p>
                        <p className="mt-0.5 text-[11.5px] text-muted-foreground">{pick(locale, meta.shortBn, meta.shortEn)}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Personal Information */}
              <div className="space-y-4">
                <p className="flex items-center gap-2 text-sm font-bold">
                  <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#F20D18] text-xs font-bold text-white">2</span>
                  {pick(locale, "ব্যক্তিগত তথ্য", "Personal Information")}
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={pick(locale, "পূর্ণ নাম *", "Full Name *")} htmlFor="app-fullName" error={fieldErrors.fullName}>
                    <Input id="app-fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={pick(locale, "আপনার পূর্ণ নাম লিখুন", "Enter your full name")} />
                  </Field>
                  <Field label={pick(locale, "ইমেইল ঠিকানা *", "Email Address *")} htmlFor="app-email" error={fieldErrors.email}>
                    <Input id="app-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="example@email.com" />
                  </Field>
                  <Field label={pick(locale, "ফোন নম্বর *", "Phone Number *")} htmlFor="app-phone" error={fieldErrors.phone}>
                    <Input id="app-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+8801XXXXXXXXX" />
                  </Field>
                  {type === "TUTOR" ? (
                    <>
                      <Field label={pick(locale, "বর্তমান ঠিকানা", "Current Address")} htmlFor="app-address" error={fieldErrors.currentAddress} optional={!isRequired("currentAddress")}>
                        <Input id="app-address" value={str("currentAddress")} onChange={(e) => setVal("currentAddress", e.target.value)} placeholder={pick(locale, "শহর / এলাকা (যেমন: ঢাকা)", "City / Area (e.g. Dhaka)")} />
                      </Field>
                      <Field label={pick(locale, "যোগাযোগের পছন্দের মাধ্যম", "Preferred Contact Method")} htmlFor="app-contact">
                        <NativeSelect id="app-contact" value={str("preferredContactMethod") || "PHONE"} onChange={(e) => setVal("preferredContactMethod", e.target.value)}>
                          <option value="PHONE">{pick(locale, "ফোন / WhatsApp", "Phone / WhatsApp")}</option>
                          <option value="EMAIL">{pick(locale, "ইমেইল", "Email")}</option>
                        </NativeSelect>
                      </Field>
                    </>
                  ) : (
                    <Field label={pick(locale, "অবস্থান", "Location")} htmlFor="app-location" error={fieldErrors.location} optional={!isRequired("location")}>
                      <Input id="app-location" value={str("location")} onChange={(e) => setVal("location", e.target.value)} placeholder={pick(locale, "শহর / জেলা (যেমন: ঢাকা)", "City / District (e.g. Dhaka)")} />
                    </Field>
                  )}
                </div>
                {type === "TUTOR" || type === "INSTRUCTOR" || type === "CAMPUS_AMBASSADOR" ? (
                  <DocUploadBox
                    label={pick(locale, "প্রোফাইল ছবি", "Profile Photo")}
                    optional={type !== "INSTRUCTOR"}
                    accept="image/*"
                    uploading={uploadingField === "profilePhoto"}
                    uploaded={documents.find((d) => d.fieldKey === "profilePhoto")}
                    onSelect={(f) => void handleFileUpload("profilePhoto", f)}
                    onRemove={() => setDocuments((p) => p.filter((d) => d.fieldKey !== "profilePhoto"))}
                  />
                ) : null}
              </div>

              {/* 3. Role-Specific Conditional Sections */}
              {type === "TUTOR" ? (
                <TutorFields str={str} setVal={setVal} fieldErrors={fieldErrors} isRequired={isRequired} locale={locale} documents={documents} uploadingField={uploadingField} onUpload={handleFileUpload} onRemoveDoc={(k) => setDocuments((p) => p.filter((d) => d.fieldKey !== k))} />
              ) : null}

              {type === "INSTRUCTOR" ? (
                <InstructorFields str={str} bool={bool} setVal={setVal} fieldErrors={fieldErrors} isRequired={isRequired} locale={locale} documents={documents} uploadingField={uploadingField} onUpload={handleFileUpload} onRemoveDoc={(k) => setDocuments((p) => p.filter((d) => d.fieldKey !== k))} />
              ) : null}

              {type === "AFFILIATE" ? (
                <AffiliateFields str={str} bool={bool} setVal={setVal} fieldErrors={fieldErrors} isRequired={isRequired} locale={locale} />
              ) : null}

              {type === "CAMPUS_AMBASSADOR" ? (
                <AmbassadorFields str={str} setVal={setVal} fieldErrors={fieldErrors} isRequired={isRequired} locale={locale} documents={documents} uploadingField={uploadingField} onUpload={handleFileUpload} onRemoveDoc={(k) => setDocuments((p) => p.filter((d) => d.fieldKey !== k))} />
              ) : null}

              {/* Submit / Draft Actions */}
              <div className="flex flex-wrap items-center gap-3 border-t border-border pt-6">
                <Button type="submit" size="lg" disabled={!isOpen || !!activeExisting} className="bg-[#F20D18] text-white hover:bg-[#F20D18]/90" data-testid="review-application-btn">
                  {pick(locale, "পর্যালোচনা ও জমা দিন", "Review & Submit")}
                  <ArrowRight className="ml-2 size-4" />
                </Button>
                {status === "signed-in" && !activeExisting ? (
                  <Button type="button" variant="outline" size="lg" loading={saveMut.isPending} onClick={() => saveMut.mutate(true)} data-testid="save-draft-btn">
                    <Save className="mr-1.5 size-4" />
                    {pick(locale, "খসড়া সংরক্ষণ করুন", "Save as Draft")}
                  </Button>
                ) : null}
              </div>
            </form>
          )}
        </section>
      </div>
    </Page>
  );
}

// ─── Role Field Sections ─────────────────────────────────────────────────────

interface RoleFieldProps {
  str: (k: string) => string;
  setVal: (k: string, v: string | boolean) => void;
  fieldErrors: Record<string, string>;
  isRequired: (k: string) => boolean;
  locale: "bn" | "en";
}

function TutorFields({
  str,
  setVal,
  fieldErrors,
  isRequired,
  locale,
  documents,
  uploadingField,
  onUpload,
  onRemoveDoc,
}: RoleFieldProps & {
  documents: UploadedDoc[];
  uploadingField: string | null;
  onUpload: (k: string, f: File | undefined) => void;
  onRemoveDoc: (k: string) => void;
}) {
  return (
    <>
      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#F20D18] text-xs font-bold text-white">3</span>
          {pick(locale, "শিক্ষাগত তথ্য", "Academic Information")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={pick(locale, "শিক্ষা প্রতিষ্ঠান / বিশ্ববিদ্যালয়", "Institution / University")} htmlFor="tut-inst" error={fieldErrors.institution} optional={!isRequired("institution")}>
            <Input id="tut-inst" value={str("institution")} onChange={(e) => setVal("institution", e.target.value)} />
          </Field>
          <Field label={pick(locale, "বিভাগ", "Department")} htmlFor="tut-dept" error={fieldErrors.department} optional={!isRequired("department")}>
            <Input id="tut-dept" value={str("department")} onChange={(e) => setVal("department", e.target.value)} />
          </Field>
          <Field label={pick(locale, "বর্তমান শিক্ষা স্তর", "Current Education Level")} htmlFor="tut-level" error={fieldErrors.educationLevel} optional={!isRequired("educationLevel")}>
            <Input id="tut-level" value={str("educationLevel")} onChange={(e) => setVal("educationLevel", e.target.value)} placeholder="e.g. Undergraduate / BSc / MSc" />
          </Field>
          <Field label={pick(locale, "শিক্ষাগত যোগ্যতা", "Academic Qualification")} htmlFor="tut-qual" error={fieldErrors.qualification} optional={!isRequired("qualification")}>
            <Input id="tut-qual" value={str("qualification")} onChange={(e) => setVal("qualification", e.target.value)} placeholder="e.g. BSc in CSE" />
          </Field>
          <Field label={pick(locale, "ফলাফল / CGPA", "Result / CGPA")} htmlFor="tut-cgpa" optional>
            <Input id="tut-cgpa" value={str("cgpa")} onChange={(e) => setVal("cgpa", e.target.value)} />
          </Field>
        </div>
      </div>

      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#F20D18] text-xs font-bold text-white">4</span>
          {pick(locale, "শিক্ষাদান সংক্রান্ত তথ্য", "Teaching Information")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={pick(locale, "যেসব বিষয় পড়াতে পারেন", "Subjects You Can Teach")} htmlFor="tut-subj" error={fieldErrors.subjects} optional={!isRequired("subjects")}>
            <Input id="tut-subj" value={str("subjects")} onChange={(e) => setVal("subjects", e.target.value)} placeholder="e.g. Mathematics, Physics, ICT, Programming" />
          </Field>
          <Field label={pick(locale, "যেসব শ্রেণি / গ্রেড পড়াতে চান", "Classes / Grades You Can Teach")} htmlFor="tut-cls" error={fieldErrors.classes} optional={!isRequired("classes")}>
            <Input id="tut-cls" value={str("classes")} onChange={(e) => setVal("classes", e.target.value)} placeholder="e.g. Class 6-10, HSC, Admission" />
          </Field>
          <Field label={pick(locale, "কারিকুলাম", "Curriculum")} htmlFor="tut-curr" error={fieldErrors.curriculum} optional={!isRequired("curriculum")}>
            <NativeSelect id="tut-curr" value={str("curriculum")} onChange={(e) => setVal("curriculum", e.target.value)}>
              <option value="">{pick(locale, "নির্বাচন করুন", "Select curriculum")}</option>
              <option value="Bangla Medium">{pick(locale, "বাংলা মাধ্যম", "Bangla Medium")}</option>
              <option value="English Version">{pick(locale, "ইংলিশ ভার্সন", "English Version")}</option>
              <option value="English Medium">{pick(locale, "ইংলিশ মিডিয়াম", "English Medium")}</option>
              <option value="Other">{pick(locale, "অন্যান্য", "Other")}</option>
            </NativeSelect>
          </Field>
          <Field label={pick(locale, "শিক্ষাদানের অভিজ্ঞতা", "Teaching Experience")} htmlFor="tut-exp" error={fieldErrors.experienceLevel} optional={!isRequired("experienceLevel")}>
            <NativeSelect id="tut-exp" value={str("experienceLevel")} onChange={(e) => setVal("experienceLevel", e.target.value)}>
              <option value="">{pick(locale, "অভিজ্ঞতা নির্বাচন করুন", "Select experience")}</option>
              <option value="0-1 years">0–1 years</option>
              <option value="1-3 years">1–3 years</option>
              <option value="3-5 years">3–5 years</option>
              <option value="5+ years">5+ years</option>
            </NativeSelect>
          </Field>
          <Field label={pick(locale, "পছন্দের শিক্ষাদান মাধ্যম", "Preferred Teaching Mode")} htmlFor="tut-mode" error={fieldErrors.teachingMode} optional={!isRequired("teachingMode")}>
            <NativeSelect id="tut-mode" value={str("teachingMode")} onChange={(e) => setVal("teachingMode", e.target.value)}>
              <option value="">{pick(locale, "নির্বাচন করুন", "Select mode")}</option>
              <option value="Online">{pick(locale, "অনলাইন", "Online")}</option>
              <option value="Offline">{pick(locale, "অফলাইন", "Offline")}</option>
              <option value="Both">{pick(locale, "উভয়", "Both")}</option>
            </NativeSelect>
          </Field>
          <Field label={pick(locale, "পছন্দের এলাকা", "Preferred Teaching Location")} htmlFor="tut-loc" optional>
            <Input id="tut-loc" value={str("preferredLocation")} onChange={(e) => setVal("preferredLocation", e.target.value)} placeholder="e.g. Mirpur, Dhanmondi, Uttara" />
          </Field>
          <Field label={pick(locale, "উপলব্ধ দিনসমূহ", "Available Days")} htmlFor="tut-days" optional>
            <Input id="tut-days" value={str("availableDays")} onChange={(e) => setVal("availableDays", e.target.value)} placeholder="e.g. Sun–Thu, Sat" />
          </Field>
          <Field label={pick(locale, "উপলব্ধ সময়", "Available Time")} htmlFor="tut-time" optional>
            <Input id="tut-time" value={str("availableTime")} onChange={(e) => setVal("availableTime", e.target.value)} placeholder="e.g. 4:00 PM – 9:00 PM" />
          </Field>
          <Field label={pick(locale, "প্রত্যাশিত মাসিক বেতন / ঘণ্টাপ্রতি রেট", "Expected Monthly Salary or Hourly Rate")} htmlFor="tut-rate" optional>
            <Input id="tut-rate" value={str("expectedRate")} onChange={(e) => setVal("expectedRate", e.target.value)} placeholder="e.g. ৳6,000/month or ৳500/hr" />
          </Field>
        </div>
        <Field label={pick(locale, "পূর্ববর্তী শিক্ষাদানের অভিজ্ঞতার বিবরণ", "Previous Teaching Experience Details")} htmlFor="tut-exp-det" optional>
          <Textarea id="tut-exp-det" rows={3} value={str("experienceDetails")} onChange={(e) => setVal("experienceDetails", e.target.value)} />
        </Field>
      </div>

      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#F20D18] text-xs font-bold text-white">5</span>
          {pick(locale, "সহায়ক ডকুমেন্ট ও অতিরিক্ত তথ্য", "Supporting Documents & Additional")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <DocUploadBox
            label={pick(locale, "সিভি / রিজিউম", "CV / Resume")}
            optional
            accept=".pdf,.doc,.docx"
            uploading={uploadingField === "cv"}
            uploaded={documents.find((d) => d.fieldKey === "cv")}
            onSelect={(f) => onUpload("cv", f)}
            onRemove={() => onRemoveDoc("cv")}
          />
          <DocUploadBox
            label={pick(locale, "একাডেমিক সনদপত্র", "Academic Certificates")}
            optional
            accept=".pdf,.jpg,.jpeg,.png"
            uploading={uploadingField === "certificates"}
            uploaded={documents.find((d) => d.fieldKey === "certificates")}
            onSelect={(f) => onUpload("certificates", f)}
            onRemove={() => onRemoveDoc("certificates")}
          />
        </div>
        <Field label={pick(locale, "আপনি কেন টিউটর হতে চান?", "Why do you want to become a tutor?")} htmlFor="tut-why" error={fieldErrors.whyJoin} optional={!isRequired("whyJoin")}>
          <Textarea id="tut-why" rows={3} value={str("whyJoin")} onChange={(e) => setVal("whyJoin", e.target.value)} />
        </Field>
        <Field label={pick(locale, "সংক্ষিপ্ত পরিচিতি", "Short Introduction")} htmlFor="tut-intro" error={fieldErrors.shortIntro} optional={!isRequired("shortIntro")}>
          <Textarea id="tut-intro" rows={3} value={str("shortIntro")} onChange={(e) => setVal("shortIntro", e.target.value)} />
        </Field>
      </div>
    </>
  );
}

function InstructorFields({
  str,
  bool,
  setVal,
  fieldErrors,
  isRequired,
  locale,
  documents,
  uploadingField,
  onUpload,
  onRemoveDoc,
}: RoleFieldProps & {
  bool: (k: string) => boolean;
  documents: UploadedDoc[];
  uploadingField: string | null;
  onUpload: (k: string, f: File | undefined) => void;
  onRemoveDoc: (k: string) => void;
}) {
  return (
    <>
      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#0865EE] text-xs font-bold text-white">3</span>
          {pick(locale, "পেশাগত তথ্য", "Professional Information")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={pick(locale, "পেশাগত পদবি", "Professional Title")} htmlFor="ins-title" error={fieldErrors.professionalTitle} optional={!isRequired("professionalTitle")}>
            <Input id="ins-title" value={str("professionalTitle")} onChange={(e) => setVal("professionalTitle", e.target.value)} placeholder="e.g. Senior Software Engineer" />
          </Field>
          <Field label={pick(locale, "বর্তমান প্রতিষ্ঠান", "Current Organization")} htmlFor="ins-org" optional>
            <Input id="ins-org" value={str("organization")} onChange={(e) => setVal("organization", e.target.value)} />
          </Field>
          <Field label={pick(locale, "শিক্ষাগত যোগ্যতা", "Education / Qualifications")} htmlFor="ins-edu" error={fieldErrors.education} optional={!isRequired("education")}>
            <Input id="ins-edu" value={str("education")} onChange={(e) => setVal("education", e.target.value)} />
          </Field>
          <Field label={pick(locale, "পেশাগত অভিজ্ঞতা", "Professional Experience")} htmlFor="ins-exp" error={fieldErrors.experience} optional={!isRequired("experience")}>
            <Input id="ins-exp" value={str("experience")} onChange={(e) => setVal("experience", e.target.value)} placeholder="e.g. 5+ years" />
          </Field>
          <Field label={pick(locale, "LinkedIn প্রোফাইল", "LinkedIn Profile")} htmlFor="ins-li" optional>
            <Input id="ins-li" type="url" value={str("linkedinUrl")} onChange={(e) => setVal("linkedinUrl", e.target.value)} placeholder="https://linkedin.com/in/..." />
          </Field>
          <Field label={pick(locale, "পোর্টফোলিও ওয়েবসাইট", "Portfolio Website")} htmlFor="ins-web" optional>
            <Input id="ins-web" type="url" value={str("portfolioUrl")} onChange={(e) => setVal("portfolioUrl", e.target.value)} placeholder="https://..." />
          </Field>
        </div>
      </div>

      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#0865EE] text-xs font-bold text-white">4</span>
          {pick(locale, "প্রস্তাবিত কোর্সের তথ্য", "Course Information")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={pick(locale, "কোর্স ক্যাটাগরি", "Course Category")} htmlFor="ins-cat" error={fieldErrors.courseCategory} optional={!isRequired("courseCategory")}>
            <Input id="ins-cat" value={str("courseCategory")} onChange={(e) => setVal("courseCategory", e.target.value)} placeholder="e.g. Web Development, AI, Data" />
          </Field>
          <Field label={pick(locale, "প্রস্তাবিত কোর্সের শিরোনাম", "Proposed Course Title")} htmlFor="ins-ctitle" error={fieldErrors.proposedCourseTitle} optional={!isRequired("proposedCourseTitle")}>
            <Input id="ins-ctitle" value={str("proposedCourseTitle")} onChange={(e) => setVal("proposedCourseTitle", e.target.value)} />
          </Field>
          <Field label={pick(locale, "যেসব বিষয় শেখাবেন", "Topics You Want to Teach")} htmlFor="ins-topics" error={fieldErrors.topics} optional={!isRequired("topics")}>
            <Input id="ins-topics" value={str("topics")} onChange={(e) => setVal("topics", e.target.value)} />
          </Field>
          <Field label={pick(locale, "লক্ষ্য দর্শক / শিক্ষার্থী", "Target Audience")} htmlFor="ins-aud" error={fieldErrors.targetAudience} optional={!isRequired("targetAudience")}>
            <Input id="ins-aud" value={str("targetAudience")} onChange={(e) => setVal("targetAudience", e.target.value)} />
          </Field>
          <Field label={pick(locale, "শিক্ষাদানের ভাষা", "Teaching Language")} htmlFor="ins-lang" error={fieldErrors.teachingLanguage} optional={!isRequired("teachingLanguage")}>
            <NativeSelect id="ins-lang" value={str("teachingLanguage")} onChange={(e) => setVal("teachingLanguage", e.target.value)}>
              <option value="">{pick(locale, "নির্বাচন করুন", "Select language")}</option>
              <option value="Bangla">{pick(locale, "বাংলা", "Bangla")}</option>
              <option value="English">{pick(locale, "ইংরেজি", "English")}</option>
              <option value="Both">{pick(locale, "বাংলা ও ইংরেজি", "Both")}</option>
            </NativeSelect>
          </Field>
          <Field label={pick(locale, "কোর্স ফরম্যাট", "Course Format")} htmlFor="ins-fmt" error={fieldErrors.courseFormat} optional={!isRequired("courseFormat")}>
            <NativeSelect id="ins-fmt" value={str("courseFormat")} onChange={(e) => setVal("courseFormat", e.target.value)}>
              <option value="">{pick(locale, "নির্বাচন করুন", "Select format")}</option>
              <option value="Recorded">{pick(locale, "রেকর্ডেড", "Recorded")}</option>
              <option value="Live">{pick(locale, "লাইভ", "Live")}</option>
              <option value="Both">{pick(locale, "উভয়", "Both")}</option>
            </NativeSelect>
          </Field>
        </div>
        <Field label={pick(locale, "কোর্সের বিবরণ", "Course Description")} htmlFor="ins-cdesc" error={fieldErrors.courseDescription} optional={!isRequired("courseDescription")}>
          <Textarea id="ins-cdesc" rows={3} value={str("courseDescription")} onChange={(e) => setVal("courseDescription", e.target.value)} />
        </Field>
        <Field label={pick(locale, "পূর্ববর্তী শিক্ষাদানের অভিজ্ঞতা", "Previous Teaching Experience")} htmlFor="ins-prev" optional>
          <Textarea id="ins-prev" rows={2} value={str("previousTeachingExperience")} onChange={(e) => setVal("previousTeachingExperience", e.target.value)} />
        </Field>
      </div>

      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#0865EE] text-xs font-bold text-white">5</span>
          {pick(locale, "পোর্টফোলিও ও সম্মতি", "Portfolio & Business Agreement")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={pick(locale, "পরিচিতি ভিডিও URL", "Introduction Video URL")} htmlFor="ins-intro-vid" optional>
            <Input id="ins-intro-vid" type="url" value={str("introVideoUrl")} onChange={(e) => setVal("introVideoUrl", e.target.value)} placeholder="https://..." />
          </Field>
          <Field label={pick(locale, "ডেমো লেসন URL", "Demo Lesson URL")} htmlFor="ins-demo-vid" optional>
            <Input id="ins-demo-vid" type="url" value={str("demoLessonUrl")} onChange={(e) => setVal("demoLessonUrl", e.target.value)} placeholder="https://..." />
          </Field>
        </div>
        <Field label={pick(locale, "পূর্ববর্তী কোর্স লিঙ্কসমূহ", "Previous Course Links")} htmlFor="ins-prev-links" optional>
          <Input id="ins-prev-links" value={str("previousCourseLinks")} onChange={(e) => setVal("previousCourseLinks", e.target.value)} />
        </Field>
        <DocUploadBox
          label={pick(locale, "সিভি / রিজিউম", "CV / Resume")}
          optional
          accept=".pdf,.doc,.docx"
          uploading={uploadingField === "cv"}
          uploaded={documents.find((d) => d.fieldKey === "cv")}
          onSelect={(f) => onUpload("cv", f)}
          onRemove={() => onRemoveDoc("cv")}
        />

        <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
          <CheckboxRow
            checked={bool("acceptedGuidelines")}
            onChange={(c) => setVal("acceptedGuidelines", c)}
            label={pick(locale, "আমি CrackNCode Academy-র ইন্সট্রাক্টর গাইডলাইনে সম্মতি দিচ্ছি। *", "I agree to CrackNCode Academy instructor guidelines. *")}
            error={fieldErrors.acceptedGuidelines}
          />
          <CheckboxRow
            checked={bool("acceptedReviewPolicy")}
            onChange={(c) => setVal("acceptedReviewPolicy", c)}
            label={pick(locale, "আমি স্বীকার করছি যে কোর্স প্রকাশের আগে পর্যালোচনা ও অনুমোদন প্রয়োজন। *", "I acknowledge that course publication requires review and approval. *")}
            error={fieldErrors.acceptedReviewPolicy}
          />
          <CheckboxRow
            checked={bool("acceptedRevenueShare")}
            onChange={(c) => setVal("acceptedRevenueShare", c)}
            label={pick(locale, "প্রকাশের আগে প্রযোজ্য ইন্সট্রাক্টর রেভিনিউ-শেয়ারিং শর্তাবলী গ্রহণ করছি। *", "I accept the applicable instructor revenue-sharing terms before publishing. *")}
            error={fieldErrors.acceptedRevenueShare}
          />
        </div>
      </div>
    </>
  );
}

function AffiliateFields({
  str,
  bool,
  setVal,
  fieldErrors,
  isRequired,
  locale,
}: RoleFieldProps & { bool: (k: string) => boolean }) {
  return (
    <>
      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-white">3</span>
          {pick(locale, "মার্কেটিং তথ্য", "Marketing Information")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={pick(locale, "অ্যাফিলিয়েট ধরন", "Affiliate Type")} htmlFor="aff-type" error={fieldErrors.affiliateType} optional={!isRequired("affiliateType")}>
            <NativeSelect id="aff-type" value={str("affiliateType")} onChange={(e) => setVal("affiliateType", e.target.value)}>
              <option value="">{pick(locale, "নির্বাচন করুন", "Select type")}</option>
              <option value="Individual">{pick(locale, "ব্যক্তিগত", "Individual")}</option>
              <option value="Student">{pick(locale, "শিক্ষার্থী", "Student")}</option>
              <option value="Content Creator">{pick(locale, "কন্টেন্ট ক্রিয়েটর", "Content Creator")}</option>
              <option value="Business">{pick(locale, "ব্যবসা প্রতিষ্ঠান", "Business")}</option>
              <option value="Community">{pick(locale, "কমিউনিটি", "Community")}</option>
              <option value="Other">{pick(locale, "অন্যান্য", "Other")}</option>
            </NativeSelect>
          </Field>
          <Field label={pick(locale, "Facebook প্রোফাইল বা পেজ", "Facebook Profile or Page")} htmlFor="aff-fb" error={fieldErrors.facebookUrl} optional={!isRequired("facebookUrl")}>
            <Input id="aff-fb" value={str("facebookUrl")} onChange={(e) => setVal("facebookUrl", e.target.value)} placeholder="https://facebook.com/..." />
          </Field>
          <Field label={pick(locale, "YouTube চ্যানেল", "YouTube Channel")} htmlFor="aff-yt" optional>
            <Input id="aff-yt" value={str("youtubeUrl")} onChange={(e) => setVal("youtubeUrl", e.target.value)} />
          </Field>
          <Field label={pick(locale, "Instagram প্রোফাইল", "Instagram Profile")} htmlFor="aff-ig" optional>
            <Input id="aff-ig" value={str("instagramUrl")} onChange={(e) => setVal("instagramUrl", e.target.value)} />
          </Field>
          <Field label={pick(locale, "ওয়েবসাইট", "Website")} htmlFor="aff-web" optional>
            <Input id="aff-web" value={str("website")} onChange={(e) => setVal("website", e.target.value)} />
          </Field>
          <Field label={pick(locale, "অডিয়েন্স সংখ্যা", "Audience Size")} htmlFor="aff-aud" optional>
            <Input id="aff-aud" value={str("audienceSize")} onChange={(e) => setVal("audienceSize", e.target.value)} placeholder="e.g. 10,000 followers" />
          </Field>
          <Field label={pick(locale, "মার্কেটিং অভিজ্ঞতা", "Marketing Experience")} htmlFor="aff-exp" error={fieldErrors.marketingExperience} optional={!isRequired("marketingExperience")}>
            <Input id="aff-exp" value={str("marketingExperience")} onChange={(e) => setVal("marketingExperience", e.target.value)} />
          </Field>
          <Field label={pick(locale, "পছন্দের প্রচার পদ্ধতি", "Preferred Promotion Methods")} htmlFor="aff-methods" error={fieldErrors.promotionMethods} optional={!isRequired("promotionMethods")}>
            <Input id="aff-methods" value={str("promotionMethods")} onChange={(e) => setVal("promotionMethods", e.target.value)} placeholder="e.g. Video reviews, Facebook groups, Blog" />
          </Field>
        </div>
        <Field label={pick(locale, "কেন আমাদের অ্যাফিলিয়েট প্রোগ্রামে যোগ দিতে চান?", "Why do you want to join our affiliate program?")} htmlFor="aff-why" error={fieldErrors.whyJoin} optional={!isRequired("whyJoin")}>
          <Textarea id="aff-why" rows={3} value={str("whyJoin")} onChange={(e) => setVal("whyJoin", e.target.value)} />
        </Field>
        <Field label={pick(locale, "কোর্সগুলো কীভাবে প্রচার করবেন?", "How do you plan to promote Academy courses?")} htmlFor="aff-plan" error={fieldErrors.promotionPlan} optional={!isRequired("promotionPlan")}>
          <Textarea id="aff-plan" rows={3} value={str("promotionPlan")} onChange={(e) => setVal("promotionPlan", e.target.value)} />
        </Field>
        <div className="rounded-xl border border-border bg-muted/30 p-4">
          <CheckboxRow
            checked={bool("acceptedTerms")}
            onChange={(c) => setVal("acceptedTerms", c)}
            label={pick(locale, "আমি অ্যাফিলিয়েট প্রোগ্রামের শর্তাবলী ও অনুমোদন নীতিমালায় সম্মতি দিচ্ছি। *", "I accept the affiliate program terms and acknowledge commission eligibility begins only after admin approval. *")}
            error={fieldErrors.acceptedTerms}
          />
        </div>
      </div>
    </>
  );
}

function AmbassadorFields({
  str,
  setVal,
  fieldErrors,
  isRequired,
  locale,
  documents,
  uploadingField,
  onUpload,
  onRemoveDoc,
}: RoleFieldProps & {
  documents: UploadedDoc[];
  uploadingField: string | null;
  onUpload: (k: string, f: File | undefined) => void;
  onRemoveDoc: (k: string) => void;
}) {
  return (
    <>
      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">3</span>
          {pick(locale, "একাডেমিক ও ক্যাম্পাস তথ্য", "Academic & Campus Information")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={pick(locale, "বিশ্ববিদ্যালয় / কলেজ", "University / College")} htmlFor="amb-uni" error={fieldErrors.university} optional={!isRequired("university")}>
            <Input id="amb-uni" value={str("university")} onChange={(e) => setVal("university", e.target.value)} />
          </Field>
          <Field label={pick(locale, "বিভাগ", "Department")} htmlFor="amb-dept" error={fieldErrors.department} optional={!isRequired("department")}>
            <Input id="amb-dept" value={str("department")} onChange={(e) => setVal("department", e.target.value)} />
          </Field>
          <Field label={pick(locale, "বর্তমান বর্ষ / সেমিস্টার", "Current Year / Semester")} htmlFor="amb-yr" error={fieldErrors.currentYear} optional={!isRequired("currentYear")}>
            <Input id="amb-yr" value={str("currentYear")} onChange={(e) => setVal("currentYear", e.target.value)} />
          </Field>
          <Field label={pick(locale, "শিক্ষার্থী আইডি", "Student ID")} htmlFor="amb-sid" optional>
            <Input id="amb-sid" value={str("studentId")} onChange={(e) => setVal("studentId", e.target.value)} />
          </Field>
          <Field label={pick(locale, "ক্যাম্পাসের অবস্থান", "Campus Location")} htmlFor="amb-loc" error={fieldErrors.campusLocation} optional={!isRequired("campusLocation")}>
            <Input id="amb-loc" value={str("campusLocation")} onChange={(e) => setVal("campusLocation", e.target.value)} />
          </Field>
        </div>
      </div>

      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm font-bold">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">4</span>
          {pick(locale, "অভিজ্ঞতা ও প্রাপ্যতা", "Experience & Availability")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={pick(locale, "সাপ্তাহিক উপলব্ধ ঘণ্টা", "Weekly Available Hours")} htmlFor="amb-hrs" error={fieldErrors.weeklyHours} optional={!isRequired("weeklyHours")}>
            <Input id="amb-hrs" value={str("weeklyHours")} onChange={(e) => setVal("weeklyHours", e.target.value)} placeholder="e.g. 6-8 hours/week" />
          </Field>
          <Field label={pick(locale, "পছন্দের কার্যক্রম", "Preferred Activities")} htmlFor="amb-act" error={fieldErrors.preferredActivities} optional={!isRequired("preferredActivities")}>
            <Input id="amb-act" value={str("preferredActivities")} onChange={(e) => setVal("preferredActivities", e.target.value)} placeholder="e.g. Workshops, Seminars, Social Media" />
          </Field>
          <Field label={pick(locale, "ক্লাব / সংগঠনে সম্পৃক্ততা", "Club / Organization Involvement")} htmlFor="amb-club" optional>
            <Input id="amb-club" value={str("clubInvolvement")} onChange={(e) => setVal("clubInvolvement", e.target.value)} />
          </Field>
          <Field label={pick(locale, "ইভেন্ট ম্যানেজমেন্ট অভিজ্ঞতা", "Event Management Experience")} htmlFor="amb-evt" optional>
            <Input id="amb-evt" value={str("eventExperience")} onChange={(e) => setVal("eventExperience", e.target.value)} />
          </Field>
          <Field label={pick(locale, "সোশ্যাল মিডিয়া অভিজ্ঞতা", "Social Media Experience")} htmlFor="amb-sm" optional>
            <Input id="amb-sm" value={str("socialMediaExperience")} onChange={(e) => setVal("socialMediaExperience", e.target.value)} />
          </Field>
          <Field label={pick(locale, "শিক্ষার্থী কমিউনিটি রিচ", "Student Community Reach")} htmlFor="amb-reach" optional>
            <Input id="amb-reach" value={str("communityReach")} onChange={(e) => setVal("communityReach", e.target.value)} />
          </Field>
        </div>
        <Field label={pick(locale, "পূর্ববর্তী নেতৃত্বের অভিজ্ঞতা", "Previous Leadership Experience")} htmlFor="amb-lead" error={fieldErrors.leadershipExperience} optional={!isRequired("leadershipExperience")}>
          <Textarea id="amb-lead" rows={2} value={str("leadershipExperience")} onChange={(e) => setVal("leadershipExperience", e.target.value)} />
        </Field>
        <Field label={pick(locale, "কেন ক্যাম্পাস অ্যাম্বাসেডর হতে চান?", "Why do you want to become a Campus Ambassador?")} htmlFor="amb-why" error={fieldErrors.whyJoin} optional={!isRequired("whyJoin")}>
          <Textarea id="amb-why" rows={3} value={str("whyJoin")} onChange={(e) => setVal("whyJoin", e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <DocUploadBox
            label={pick(locale, "সিভি", "CV")}
            optional
            accept=".pdf,.doc,.docx"
            uploading={uploadingField === "cv"}
            uploaded={documents.find((d) => d.fieldKey === "cv")}
            onSelect={(f) => onUpload("cv", f)}
            onRemove={() => onRemoveDoc("cv")}
          />
          <DocUploadBox
            label={pick(locale, "স্টুডেন্ট আইডি কার্ড", "Student ID")}
            optional
            accept=".pdf,.jpg,.jpeg,.png"
            uploading={uploadingField === "studentId"}
            uploaded={documents.find((d) => d.fieldKey === "studentId")}
            onSelect={(f) => onUpload("studentId", f)}
            onRemove={() => onRemoveDoc("studentId")}
          />
        </div>
      </div>
    </>
  );
}

function CheckboxRow({
  checked,
  onChange,
  label,
  error,
}: {
  checked: boolean;
  onChange: (c: boolean) => void;
  label: string;
  error?: string;
}) {
  return (
    <div>
      <label className="flex cursor-pointer items-start gap-2.5 text-sm">
        <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5" />
        <span>{label}</span>
      </label>
      {error ? <p className="mt-1 text-xs font-medium text-danger">{error}</p> : null}
    </div>
  );
}

function DocUploadBox({
  label,
  optional,
  accept,
  uploading,
  uploaded,
  onSelect,
  onRemove,
}: {
  label: string;
  optional?: boolean;
  accept: string;
  uploading: boolean;
  uploaded?: UploadedDoc;
  onSelect: (file: File | undefined) => void;
  onRemove: () => void;
}) {
  const { locale } = useLocale();
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="rounded-xl border border-dashed border-border bg-muted/20 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-foreground">
          {label} {optional ? <span className="font-normal text-muted-foreground">({pick(locale, "ঐচ্ছিক", "optional")})</span> : null}
        </span>
        {uploaded ? (
          <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 text-xs text-danger hover:underline">
            <X className="size-3.5" /> {pick(locale, "সরান", "Remove")}
          </button>
        ) : null}
      </div>
      {uploaded ? (
        <p className="mt-2 flex items-center gap-2 truncate text-xs font-medium text-foreground">
          <FileText className="size-4 shrink-0 text-[#F20D18]" />
          <span className="truncate">{uploaded.fileName}</span>
        </p>
      ) : (
        <div className="mt-2">
          <input ref={ref} type="file" accept={accept} hidden onChange={(e) => onSelect(e.target.files?.[0])} />
          <Button type="button" variant="outline" size="sm" loading={uploading} onClick={() => ref.current?.click()}>
            <Upload className="mr-1.5 size-3.5" />
            {pick(locale, "ফাইল নির্বাচন করুন", "Choose file")}
          </Button>
        </div>
      )}
    </div>
  );
}
