"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApplicationDto } from "@open-lms/types";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Lock,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Textarea,
  toast,
} from "@open-lms/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";
import { qk } from "@/lib/query-keys";
import { ROLE_META, STATUS_META, roleLabel, statusLabel } from "./recruitment-i18n";

const WITHDRAWABLE_STATUSES = new Set([
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "SHORTLISTED",
  "INTERVIEW_SCHEDULED",
  "INFO_REQUIRED",
]);

function formatDate(iso: string | null | undefined, locale: "bn" | "en") {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function statusTone(tone: "neutral" | "primary" | "success" | "warning" | "danger") {
  return tone;
}

export function MyApplicationsPage() {
  const { locale } = useLocale();
  const { user, status: authStatus } = useAuth();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [responseText, setResponseText] = useState("");
  const [withdrawTarget, setWithdrawTarget] = useState<ApplicationDto | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);

  const appsQuery = useQuery({
    queryKey: qk.recruitment.myApplications,
    queryFn: () => api().recruitment.myApplications(),
    enabled: Boolean(user),
  });

  const profilesQuery = useQuery({
    queryKey: qk.recruitment.myProfiles,
    queryFn: () => api().recruitment.myProfiles(),
    enabled: Boolean(user),
  });

  const respondMutation = useMutation({
    mutationFn: ({ id, response }: { id: string; response: string }) =>
      api().recruitment.respond(id, { response }),
    onSuccess: () => {
      toast.success(
        pick(locale, "আপনার উত্তর পাঠানো হয়েছে", "Your response has been submitted"),
      );
      setResponseText("");
      qc.invalidateQueries({ queryKey: qk.recruitment.myApplications });
    },
    onError: (err) => {
      toast.error(errorMessage(err, locale));
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: (id: string) => api().recruitment.withdraw(id),
    onSuccess: () => {
      toast.success(pick(locale, "আবেদন প্রত্যাহার করা হয়েছে", "Application withdrawn"));
      setWithdrawTarget(null);
      qc.invalidateQueries({ queryKey: qk.recruitment.myApplications });
    },
    onError: (err) => {
      toast.error(errorMessage(err, locale));
    },
  });

  async function handleDownload(appId: string, docId: string) {
    setDownloadingDocId(docId);
    try {
      const res = await api().recruitment.downloadDocument(appId, docId);
      window.open(res.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(errorMessage(err, locale));
    } finally {
      setDownloadingDocId(null);
    }
  }

  if (authStatus === "loading") {
    return (
      <div className="min-h-[60vh] bg-[#F4F5F8] py-16 text-center text-sm text-neutral-500 dark:bg-[#0D1017]">
        {pick(locale, "লোড হচ্ছে...", "Loading...")}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[70vh] bg-[#F4F5F8] py-16 dark:bg-[#0D1017]">
        <div className="mx-auto max-w-md px-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-sm dark:border-neutral-800 dark:bg-[#161A23]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F20D18]/10 text-[#F20D18]">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-[#111318] dark:text-white">
              {pick(locale, "সাইন ইন প্রয়োজন", "Sign in required")}
            </h1>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              {pick(
                locale,
                "আপনার আবেদনের অবস্থা ও অনবোর্ডিং দেখতে আপনার অ্যাকাউন্টে সাইন ইন করুন।",
                "Sign in to view your application status and team onboarding.",
              )}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <Button asChild className="rounded-xl bg-[#F20D18] text-white hover:bg-[#d80b15]">
                <Link href="/login?next=/join-our-team/my-applications">
                  {pick(locale, "সাইন ইন করুন", "Sign in")}
                </Link>
              </Button>
              <Button asChild variant="outline" className="rounded-xl">
                <Link href="/join-our-team">
                  {pick(locale, "ফিরে যান", "Back")}
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const applications = appsQuery.data ?? [];
  const activeApp =
    applications.find((a) => a.id === selectedId) ?? applications[0] ?? null;
  const profiles = profilesQuery.data;
  const approvedInstructor = applications.some(
    (a) => a.type === "INSTRUCTOR" && a.status === "APPROVED",
  );
  const hasProfiles = Boolean(
    profiles?.tutor || profiles?.affiliate || profiles?.campusAmbassador || approvedInstructor,
  );

  return (
    <div className="min-h-screen bg-[#F4F5F8] py-10 dark:bg-[#0D1017]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#F20D18]/20 bg-[#F20D18]/10 px-3 py-1 text-xs font-semibold text-[#F20D18]">
              <Sparkles className="h-3.5 w-3.5" />
              {pick(locale, "আমার আবেদনসমূহ", "Applicant Dashboard")}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#111318] dark:text-white sm:text-3xl">
              {pick(locale, "টিম আবেদন ও অনবোর্ডিং", "My Applications & Onboarding")}
            </h1>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              {pick(
                locale,
                "আপনার আবেদনের সর্বশেষ অবস্থা, ইন্টারভিউ সূচি ও সক্রিয় প্রোফাইল দেখুন।",
                "Track your application status, interview schedule, and active team profiles.",
              )}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button asChild variant="outline" className="rounded-xl">
              <Link href="/join-our-team">
                {pick(locale, "টিম পেজ", "Join Our Team")}
              </Link>
            </Button>
            <Button
              asChild
              className="rounded-xl bg-[#F20D18] text-white hover:bg-[#d80b15]"
            >
              <Link href="/join-our-team/apply">
                <Plus className="mr-1.5 h-4 w-4" />
                {pick(locale, "নতুন আবেদন", "New Application")}
              </Link>
            </Button>
          </div>
        </div>

        {hasProfiles && (
          <section className="mb-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {pick(locale, "সক্রিয় টিম প্রোফাইল", "Active Team Profiles")}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {approvedInstructor && (
                <div className="rounded-2xl border border-[#0865EE]/25 bg-white p-5 shadow-sm dark:border-[#0865EE]/35 dark:bg-[#161A23]">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#0865EE]/10 text-[#0865EE]">
                      <Video className="h-5 w-5" />
                    </span>
                    <Badge tone="success">
                      {pick(locale, "সক্রিয়", "Active")}
                    </Badge>
                  </div>
                  <h3 className="mt-3 font-semibold text-[#111318] dark:text-white">
                    {pick(locale, "ইন্সট্রাক্টর প্যানেল", "Instructor Workspace")}
                  </h3>
                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                    {pick(
                      locale,
                      "আপনার অনুমোদিত ইন্সট্রাক্টর অ্যাক্সেস সক্রিয় রয়েছে।",
                      "Your instructor access is active. Create and manage courses.",
                    )}
                  </p>
                  <Button asChild variant="outline" size="sm" className="mt-4 w-full rounded-lg">
                    <Link href="/instructor">
                      {pick(locale, "ইন্সট্রাক্টর ড্যাশবোর্ড", "Open Instructor Studio")}
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              )}

              {profiles?.tutor && (
                <div className="rounded-2xl border border-[#F20D18]/25 bg-white p-5 shadow-sm dark:border-[#F20D18]/35 dark:bg-[#161A23]">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F20D18]/10 text-[#F20D18]">
                      <GraduationCap className="h-5 w-5" />
                    </span>
                    <Badge tone="success">{profiles.tutor.status}</Badge>
                  </div>
                  <h3 className="mt-3 font-semibold text-[#111318] dark:text-white">
                    {pick(locale, "টিউটর প্রোফাইল", "Tutor Profile")}
                  </h3>
                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                    {pick(locale, "বিষয়সমূহ:", "Subjects:")}{" "}
                    {profiles.tutor.subjects.length > 0
                      ? profiles.tutor.subjects.join(", ")
                      : "—"}
                  </p>
                  <p className="mt-2 text-[11px] text-neutral-500">
                    {pick(locale, "অনুমোদিত:", "Approved:")}{" "}
                    {formatDate(profiles.tutor.approvedAt, locale)}
                  </p>
                </div>
              )}

              {profiles?.affiliate && (
                <div className="rounded-2xl border border-amber-500/25 bg-white p-5 shadow-sm dark:border-amber-500/35 dark:bg-[#161A23]">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      <Megaphone className="h-5 w-5" />
                    </span>
                    <Badge tone="success">{profiles.affiliate.status}</Badge>
                  </div>
                  <h3 className="mt-3 font-semibold text-[#111318] dark:text-white">
                    {pick(locale, "অ্যাফিলিয়েট পার্টনার", "Affiliate Partner")}
                  </h3>
                  <div className="mt-2 rounded-lg bg-neutral-100 px-3 py-2 font-mono text-xs font-semibold text-[#111318] dark:bg-neutral-800 dark:text-white">
                    {pick(locale, "রেফারেল কোড:", "Code:")} {profiles.affiliate.referralCode}
                  </div>
                  <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
                    {pick(locale, "কমিশন হার:", "Commission:")}{" "}
                    {(profiles.affiliate.commissionRateBps / 100).toFixed(1)}%
                  </p>
                </div>
              )}

              {profiles?.campusAmbassador && (
                <div className="rounded-2xl border border-emerald-500/25 bg-white p-5 shadow-sm dark:border-emerald-500/35 dark:bg-[#161A23]">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <Users className="h-5 w-5" />
                    </span>
                    <Badge tone="success">{profiles.campusAmbassador.status}</Badge>
                  </div>
                  <h3 className="mt-3 font-semibold text-[#111318] dark:text-white">
                    {pick(locale, "ক্যাম্পাস অ্যাম্বাসেডর", "Campus Ambassador")}
                  </h3>
                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                    {pick(locale, "প্রতিষ্ঠান:", "Campus:")}{" "}
                    {profiles.campusAmbassador.university ?? "—"}
                  </p>
                  <p className="mt-2 text-[11px] text-neutral-500">
                    {pick(locale, "অনুমোদিত:", "Approved:")}{" "}
                    {formatDate(profiles.campusAmbassador.approvedAt, locale)}
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {appsQuery.isLoading ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-500 dark:border-neutral-800 dark:bg-[#161A23]">
            {pick(locale, "আবেদন লোড হচ্ছে...", "Loading your applications...")}
          </div>
        ) : applications.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center dark:border-neutral-700 dark:bg-[#161A23]">
            <FileText className="mx-auto h-10 w-10 text-neutral-400" />
            <h2 className="mt-4 text-lg font-semibold text-[#111318] dark:text-white">
              {pick(locale, "এখনও কোনো আবেদন নেই", "No applications yet")}
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-neutral-600 dark:text-neutral-400">
              {pick(
                locale,
                "টিউটর, ইন্সট্রাক্টর, অ্যাফিলিয়েট পার্টনার অথবা ক্যাম্পাস অ্যাম্বাসেডর হিসেবে যোগ দিতে আবেদন করুন।",
                "Apply to join CrackNCode Academy as a Tutor, Instructor, Affiliate Partner, or Campus Ambassador.",
              )}
            </p>
            <Button
              asChild
              className="mt-6 rounded-xl bg-[#F20D18] text-white hover:bg-[#d80b15]"
            >
              <Link href="/join-our-team/apply">
                {pick(locale, "আবেদন শুরু করুন", "Start an Application")}
                <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              {applications.map((app) => {
                const meta = ROLE_META[app.type];
                const st = STATUS_META[app.status];
                const isSelected = activeApp?.id === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setSelectedId(app.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      isSelected
                        ? "border-[#F20D18] bg-white shadow-md dark:bg-[#161A23]"
                        : "border-neutral-200 bg-white/80 hover:border-neutral-300 dark:border-neutral-800 dark:bg-[#161A23]/80"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${meta.accentBg} ${meta.accentText}`}
                        >
                          {roleLabel(app.type, locale)}
                        </span>
                        <div className="mt-2 font-mono text-xs text-neutral-500">
                          {app.applicationCode}
                        </div>
                      </div>
                      <Badge tone={statusTone(st.tone)}>
                        {statusLabel(app.status, locale)}
                      </Badge>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-neutral-500">
                      <span>
                        {app.submittedAt
                          ? `${pick(locale, "জমা:", "Submitted:")} ${formatDate(app.submittedAt, locale)}`
                          : pick(locale, "খসড়া সংরক্ষিত", "Saved as draft")}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeApp && (
              <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-[#161A23] lg:col-span-7">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-neutral-500">
                        {activeApp.applicationCode}
                      </span>
                      <Badge tone={statusTone(STATUS_META[activeApp.status].tone)}>
                        {statusLabel(activeApp.status, locale)}
                      </Badge>
                    </div>
                    <h2 className="mt-1 text-xl font-bold text-[#111318] dark:text-white">
                      {roleLabel(activeApp.type, locale)}
                    </h2>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      {pick(locale, "সর্বশেষ আপডেট:", "Last updated:")}{" "}
                      {formatDate(activeApp.updatedAt, locale)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeApp.status === "DRAFT" && (
                      <Button
                        asChild
                        size="sm"
                        className="rounded-xl bg-[#0865EE] text-white hover:bg-[#0756cc]"
                      >
                        <Link href={`/join-our-team/apply?type=${activeApp.type}`}>
                          {pick(locale, "খসড়া সম্পাদনা করুন", "Continue Draft")}
                        </Link>
                      </Button>
                    )}
                    {WITHDRAWABLE_STATUSES.has(activeApp.status) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setWithdrawTarget(activeApp)}
                        className="rounded-xl border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        {pick(locale, "প্রত্যাহার", "Withdraw")}
                      </Button>
                    )}
                  </div>
                </div>

                {activeApp.status === "INTERVIEW_SCHEDULED" && activeApp.interviewAt && (
                  <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
                    <div className="flex items-center gap-2 font-semibold text-amber-900 dark:text-amber-300">
                      <Calendar className="h-4 w-4" />
                      {pick(locale, "ইন্টারভিউ / ডেমো নির্ধারিত", "Interview / Demo Scheduled")}
                    </div>
                    <p className="mt-1 text-sm text-amber-800 dark:text-amber-200">
                      {formatDate(activeApp.interviewAt, locale)}
                    </p>
                    {activeApp.interviewNotes && (
                      <p className="mt-1.5 text-xs text-amber-800/90 dark:text-amber-200/90">
                        {activeApp.interviewNotes}
                      </p>
                    )}
                    {activeApp.interviewLink && (
                      <a
                        href={activeApp.interviewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0865EE] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0756cc]"
                      >
                        {pick(locale, "মিটিং লিংকে যোগ দিন", "Join Interview Link")}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                )}

                {activeApp.applicantMessage && (
                  <div className="mt-5 rounded-xl border border-[#0865EE]/25 bg-[#0865EE]/5 p-4 dark:border-[#0865EE]/40">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0865EE]">
                      <MessageSquare className="h-3.5 w-3.5" />
                      {pick(locale, "রিভিউ টিমের বার্তা", "Message from Review Team")}
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm text-neutral-800 dark:text-neutral-200">
                      {activeApp.applicantMessage}
                    </p>
                  </div>
                )}

                {activeApp.status === "INFO_REQUIRED" && (
                  <div className="mt-5 rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-900/50">
                    <label className="block text-sm font-semibold text-[#111318] dark:text-white">
                      {pick(locale, "অতিরিক্ত তথ্য প্রদান করুন", "Provide Requested Information")}
                    </label>
                    <Textarea
                      value={responseText}
                      onChange={(e) => setResponseText(e.target.value)}
                      rows={3}
                      placeholder={pick(
                        locale,
                        "আপনার উত্তর এখানে লিখুন...",
                        "Write your response here...",
                      )}
                      className="mt-2"
                    />
                    <div className="mt-3 flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        disabled={respondMutation.isPending || !responseText.trim()}
                        onClick={() =>
                          respondMutation.mutate({
                            id: activeApp.id,
                            response: responseText.trim(),
                          })
                        }
                        className="rounded-xl bg-[#F20D18] text-white hover:bg-[#d80b15]"
                      >
                        <Send className="mr-1.5 h-3.5 w-3.5" />
                        {respondMutation.isPending
                          ? pick(locale, "পাঠানো হচ্ছে...", "Sending...")
                          : pick(locale, "উত্তর পাঠান", "Submit Response")}
                      </Button>
                    </div>
                  </div>
                )}

                {activeApp.applicantResponse && (
                  <div className="mt-4 rounded-xl border border-neutral-200 p-3 text-xs dark:border-neutral-800">
                    <div className="font-semibold text-neutral-600 dark:text-neutral-400">
                      {pick(locale, "আপনার পাঠানো উত্তর:", "Your submitted response:")}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-neutral-800 dark:text-neutral-200">
                      {activeApp.applicantResponse}
                    </p>
                  </div>
                )}

                {activeApp.documents.length > 0 && (
                  <div className="mt-6">
                    <h3 className="text-sm font-semibold text-[#111318] dark:text-white">
                      {pick(locale, "সংযুক্ত ডকুমেন্ট", "Uploaded Documents")}
                    </h3>
                    <div className="mt-2 space-y-2">
                      {activeApp.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between rounded-xl border border-neutral-200 px-3 py-2 text-xs dark:border-neutral-800"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <FileText className="h-4 w-4 shrink-0 text-[#0865EE]" />
                            <span className="truncate font-medium text-neutral-800 dark:text-neutral-200">
                              {doc.fileName}
                            </span>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={downloadingDocId === doc.id}
                            onClick={() => handleDownload(activeApp.id, doc.id)}
                          >
                            <Download className="mr-1 h-3.5 w-3.5" />
                            {pick(locale, "ডাউনলোড", "Download")}
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-6">
                  <h3 className="text-sm font-semibold text-[#111318] dark:text-white">
                    {pick(locale, "আবেদনের টাইমলাইন", "Status Timeline")}
                  </h3>
                  <div className="mt-3 space-y-3">
                    {activeApp.history.map((item) => (
                      <div key={item.id} className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-[#0865EE] dark:bg-neutral-800">
                          {item.toStatus === "APPROVED" ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 text-xs">
                          <div className="font-semibold text-[#111318] dark:text-white">
                            {statusLabel(item.toStatus, locale)}
                          </div>
                          <div className="text-neutral-500">
                            {formatDate(item.createdAt, locale)}
                          </div>
                          {item.applicantMessage && (
                            <p className="mt-1 rounded-lg bg-neutral-50 p-2 text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
                              {item.applicantMessage}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <Dialog
        open={Boolean(withdrawTarget)}
        onOpenChange={(open) => {
          if (!open) setWithdrawTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-[#F20D18]" />
              {pick(locale, "আবেদন প্রত্যাহার করবেন?", "Withdraw Application?")}
            </DialogTitle>
            <DialogDescription>
              {pick(
                locale,
                "প্রত্যাহার করলে এই আবেদনটির পর্যালোচনা বন্ধ হয়ে যাবে। প্রয়োজন হলে পরে নতুন আবেদন করতে পারবেন।",
                "Withdrawing stops review of this application. You can submit a new application later if needed.",
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogBody />
          <DialogFooter>
            <Button variant="outline" onClick={() => setWithdrawTarget(null)}>
              {pick(locale, "বাতিল", "Cancel")}
            </Button>
            <Button
              variant="danger"
              disabled={withdrawMutation.isPending}
              onClick={() => {
                if (withdrawTarget) withdrawMutation.mutate(withdrawTarget.id);
              }}
            >
              <ShieldCheck className="mr-1.5 h-4 w-4" />
              {withdrawMutation.isPending
                ? pick(locale, "প্রত্যাহার হচ্ছে...", "Withdrawing...")
                : pick(locale, "হ্যাঁ, প্রত্যাহার করুন", "Yes, Withdraw")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
