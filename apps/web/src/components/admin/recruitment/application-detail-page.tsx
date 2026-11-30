"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApplicationStatus } from "@open-lms/types";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Lock,
  Mail,
  MessageSquare,
  Send,
  ShieldCheck,
  UserCheck,
  XCircle,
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
  Input,
  NativeSelect,
  Skeleton,
  Textarea,
  toast,
} from "@open-lms/ui";
import {
  ROLE_META,
  STATUS_META,
  roleLabel,
  statusLabel,
} from "@/components/join-team/recruitment-i18n";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";
import { AdminPage, AreaGate, useAdminSession } from "../shell";

function statusTone(tone: "neutral" | "primary" | "success" | "warning" | "danger") {
  return tone;
}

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

function formatFieldValue(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  if (Array.isArray(val)) return val.join(", ");
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

export function AdminApplicationDetailPage({ id }: { id: string }) {
  const { locale } = useLocale();
  const viewer = useAdminSession();
  const qc = useQueryClient();

  const [applicantMessage, setApplicantMessage] = useState("");
  const [interviewAt, setInterviewAt] = useState("");
  const [interviewLink, setInterviewLink] = useState("");
  const [interviewNotes, setInterviewNotes] = useState("");
  const [noteText, setNoteText] = useState("");
  const [confirmDecision, setConfirmDecision] = useState<"APPROVED" | "REJECTED" | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);

  const canReview = viewer.canPerm("recruitment.review");
  const canApprove = viewer.canPerm("recruitment.approve");

  const detailQ = useQuery({
    queryKey: ["admin", "recruitment", "detail", id],
    queryFn: () => api().adminRecruitment.get(id),
  });

  const empsQ = useQuery({
    queryKey: ["admin", "org-employees"],
    queryFn: () => api().admin.employees({}),
    enabled: canReview || viewer.can("employees"),
  });

  function invalidate() {
    void qc.invalidateQueries({ queryKey: ["admin", "recruitment", "detail", id] });
    void qc.invalidateQueries({ queryKey: ["admin", "recruitment", "list"] });
    void qc.invalidateQueries({ queryKey: ["admin", "recruitment", "stats"] });
  }

  const statusMut = useMutation({
    mutationFn: (body: {
      status: ApplicationStatus;
      applicantMessage?: string | null;
      interviewAt?: string | null;
      interviewLink?: string | null;
      interviewNotes?: string | null;
    }) => api().adminRecruitment.updateStatus(id, body),
    onSuccess: () => {
      toast.success(pick(locale, "স্ট্যাটাস আপডেট হয়েছে", "Application status updated"));
      setApplicantMessage("");
      setConfirmDecision(null);
      invalidate();
    },
    onError: (err) => {
      toast.error(errorMessage(err, locale));
    },
  });

  const reviewerMut = useMutation({
    mutationFn: (reviewerId: string | null) =>
      api().adminRecruitment.assignReviewer(id, reviewerId),
    onSuccess: () => {
      toast.success(pick(locale, "রিভিউয়ার নির্ধারণ করা হয়েছে", "Reviewer updated"));
      invalidate();
    },
    onError: (err) => {
      toast.error(errorMessage(err, locale));
    },
  });

  const noteMut = useMutation({
    mutationFn: (note: string) => api().adminRecruitment.addNote(id, note),
    onSuccess: () => {
      toast.success(pick(locale, "নোট যোগ করা হয়েছে", "Internal note added"));
      setNoteText("");
      invalidate();
    },
    onError: (err) => {
      toast.error(errorMessage(err, locale));
    },
  });

  async function handleDownload(docId: string) {
    setDownloadingDocId(docId);
    try {
      const res = await api().adminRecruitment.downloadDocument(id, docId);
      window.open(res.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(errorMessage(err, locale));
    } finally {
      setDownloadingDocId(null);
    }
  }

  const app = detailQ.data;
  const employees = empsQ.data ?? [];

  return (
    <AreaGate area="recruitment">
      <AdminPage
        title={app ? `${app.fullName} (${app.applicationCode})` : pick(locale, "আবেদন পর্যালোচনা", "Application Review")}
        description={
          app
            ? `${roleLabel(app.type, locale)} · ${app.email} · ${app.phone}`
            : pick(locale, "আবেদনের বিস্তারিত তথ্য লোড হচ্ছে...", "Loading application details...")
        }
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/recruitment">
              <ArrowLeft className="mr-1.5 size-4" />
              {pick(locale, "সব আবেদন", "All Applications")}
            </Link>
          </Button>
        }
      >
        {detailQ.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : !app ? (
          <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            {pick(locale, "আবেদনটি পাওয়া যায়নি।", "Application not found.")}
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-block rounded-md px-2.5 py-1 text-xs font-semibold ${ROLE_META[app.type].accentBg} ${ROLE_META[app.type].accentText}`}
                    >
                      {roleLabel(app.type, locale)}
                    </span>
                    <Badge tone={statusTone(STATUS_META[app.status].tone)}>
                      {statusLabel(app.status, locale)}
                    </Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {pick(locale, "জমা:", "Submitted:")} {formatDate(app.submittedAt, locale)}
                  </div>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-border p-3 text-xs">
                    <div className="text-muted-foreground">{pick(locale, "পূর্ণ নাম", "Full Name")}</div>
                    <div className="mt-0.5 font-semibold">{app.fullName}</div>
                  </div>
                  <div className="rounded-lg border border-border p-3 text-xs">
                    <div className="text-muted-foreground">{pick(locale, "ইমেইল", "Email")}</div>
                    <div className="mt-0.5 font-semibold">{app.email}</div>
                  </div>
                  <div className="rounded-lg border border-border p-3 text-xs">
                    <div className="text-muted-foreground">{pick(locale, "ফোন", "Phone")}</div>
                    <div className="mt-0.5 font-semibold">{app.phone || "—"}</div>
                  </div>
                  <div className="rounded-lg border border-border p-3 text-xs">
                    <div className="text-muted-foreground">{pick(locale, "অ্যাকাউন্ট", "Account")}</div>
                    <div className="mt-0.5 font-semibold">
                      {app.applicant.displayName} (@{app.applicant.username})
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-5">
                <h2 className="text-sm font-semibold">
                  {pick(locale, "আবেদন ফর্মের তথ্য", "Submitted Form Details")}
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {Object.entries(app.formData ?? {}).map(([key, val]) => (
                    <div key={key} className="rounded-lg border border-border/80 bg-muted/20 p-3 text-xs">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                        {key}
                      </div>
                      <div className="mt-1 whitespace-pre-wrap break-words font-medium text-foreground">
                        {formatFieldValue(val)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {app.documents.length > 0 && (
                <div className="rounded-xl border border-border bg-card p-5">
                  <h2 className="text-sm font-semibold">
                    {pick(locale, "সংযুক্ত ডকুমেন্ট", "Uploaded Documents")}
                  </h2>
                  <div className="mt-3 space-y-2">
                    {app.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <FileText className="size-4 shrink-0 text-[#0865EE]" />
                          <span className="truncate font-medium">{doc.fileName}</span>
                          <span className="text-muted-foreground">({doc.fieldKey})</span>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={downloadingDocId === doc.id}
                          onClick={() => handleDownload(doc.id)}
                        >
                          <Download className="mr-1.5 size-3.5" />
                          {pick(locale, "ডাউনলোড", "Download")}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {app.applicantResponse && (
                <div className="rounded-xl border border-[#0865EE]/30 bg-[#0865EE]/5 p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0865EE]">
                    <MessageSquare className="size-3.5" />
                    {pick(locale, "আবেদনকারীর উত্তর", "Applicant Response")}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{app.applicantResponse}</p>
                </div>
              )}

              <div className="rounded-xl border border-border bg-card p-5">
                <h2 className="text-sm font-semibold">
                  {pick(locale, "স্ট্যাটাস টাইমলাইন", "Status Timeline")}
                </h2>
                <div className="mt-4 space-y-3">
                  {app.history.map((item) => (
                    <div key={item.id} className="flex items-start gap-3 text-xs">
                      <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-muted">
                        <Clock className="size-3.5 text-muted-foreground" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">
                          {item.fromStatus ? `${statusLabel(item.fromStatus, locale)} → ` : ""}
                          {statusLabel(item.toStatus, locale)}
                        </div>
                        <div className="text-muted-foreground">
                          {formatDate(item.createdAt, locale)}
                          {item.actor ? ` · ${item.actor.displayName}` : ""}
                        </div>
                        {item.applicantMessage && (
                          <p className="mt-1 rounded-md bg-muted/50 p-2">{item.applicantMessage}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {app.notifications.length > 0 && (
                <div className="rounded-xl border border-border bg-card p-5">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Mail className="size-4 text-muted-foreground" />
                    {pick(locale, "ইমেইল বিজ্ঞপ্তি লগ", "Notification Log")}
                  </h2>
                  <div className="mt-3 space-y-2 text-xs">
                    {app.notifications.map((n) => (
                      <div key={n.id} className="rounded-lg border border-border p-3">
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span>{n.subject}</span>
                          <Badge tone={n.emailSent ? "success" : "neutral"}>
                            {n.emailSent ? "Sent" : n.emailMode ?? "Logged"}
                          </Badge>
                        </div>
                        <div className="mt-1 text-muted-foreground">
                          {formatDate(n.createdAt, locale)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-6 lg:col-span-4">
              {canReview && (
                <div className="rounded-xl border border-border bg-card p-5">
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <UserCheck className="size-4 text-[#0865EE]" />
                    {pick(locale, "রিভিউয়ার নির্ধারণ", "Assigned Reviewer")}
                  </h2>
                  <NativeSelect
                    className="mt-3"
                    value={app.assignedReviewer?.id ?? ""}
                    disabled={reviewerMut.isPending}
                    onChange={(e) =>
                      reviewerMut.mutate(e.target.value ? e.target.value : null)
                    }
                  >
                    <option value="">{pick(locale, "কেউ নির্ধারিত নয়", "Unassigned")}</option>
                    {employees.map((emp) => (
                      <option key={emp.userId} value={emp.userId}>
                        {emp.user.displayName} ({emp.user.email})
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}

              {canReview && (
                <div className="space-y-4 rounded-xl border border-border bg-card p-5">
                  <h2 className="text-sm font-semibold">
                    {pick(locale, "পর্যালোচনা অ্যাকশন", "Review Actions")}
                  </h2>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">
                      {pick(locale, "আবেদনকারীর জন্য বার্তা (ঐচ্ছিক)", "Message to Applicant (optional)")}
                    </label>
                    <Textarea
                      rows={3}
                      value={applicantMessage}
                      onChange={(e) => setApplicantMessage(e.target.value)}
                      placeholder={pick(
                        locale,
                        "স্ট্যাটাস পরিবর্তনের সাথে ইমেইল ও ড্যাশবোর্ডে দেখানো হবে...",
                        "Shown in email and applicant dashboard...",
                      )}
                      className="mt-1.5"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={statusMut.isPending}
                      onClick={() =>
                        statusMut.mutate({
                          status: "UNDER_REVIEW",
                          applicantMessage: applicantMessage.trim() || null,
                        })
                      }
                    >
                      {pick(locale, "পর্যালোচনা", "Under Review")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={statusMut.isPending}
                      onClick={() =>
                        statusMut.mutate({
                          status: "SHORTLISTED",
                          applicantMessage: applicantMessage.trim() || null,
                        })
                      }
                    >
                      {pick(locale, "শর্টলিস্ট", "Shortlist")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="col-span-2"
                      disabled={statusMut.isPending}
                      onClick={() =>
                        statusMut.mutate({
                          status: "INFO_REQUIRED",
                          applicantMessage: applicantMessage.trim() || null,
                        })
                      }
                    >
                      {pick(locale, "অতিরিক্ত তথ্য চান", "Request More Info")}
                    </Button>
                  </div>

                  <div className="border-t border-border pt-4">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Calendar className="size-3.5 text-amber-500" />
                      {pick(locale, "ইন্টারভিউ নির্ধারণ", "Schedule Interview")}
                    </div>
                    <div className="mt-2 space-y-2">
                      <Input
                        type="datetime-local"
                        value={interviewAt}
                        onChange={(e) => setInterviewAt(e.target.value)}
                      />
                      <Input
                        type="url"
                        value={interviewLink}
                        onChange={(e) => setInterviewLink(e.target.value)}
                        placeholder="https://meet.google.com/..."
                      />
                      <Textarea
                        rows={2}
                        value={interviewNotes}
                        onChange={(e) => setInterviewNotes(e.target.value)}
                        placeholder={pick(locale, "ইন্টারভিউ নির্দেশনা...", "Interview instructions...")}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full"
                        disabled={statusMut.isPending || !interviewAt}
                        onClick={() =>
                          statusMut.mutate({
                            status: "INTERVIEW_SCHEDULED",
                            applicantMessage: applicantMessage.trim() || null,
                            interviewAt: new Date(interviewAt).toISOString(),
                            interviewLink: interviewLink.trim() || null,
                            interviewNotes: interviewNotes.trim() || null,
                          })
                        }
                      >
                        {pick(locale, "ইন্টারভিউ নির্ধারণ করুন", "Schedule Interview")}
                      </Button>
                    </div>
                  </div>

                  {canApprove && (
                    <div className="grid grid-cols-2 gap-2 border-t border-border pt-4">
                      <Button
                        type="button"
                        size="sm"
                        disabled={statusMut.isPending || app.status === "APPROVED"}
                        onClick={() => setConfirmDecision("APPROVED")}
                        className="bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="mr-1.5 size-4" />
                        {pick(locale, "অনুমোদন", "Approve")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={statusMut.isPending || app.status === "REJECTED"}
                        onClick={() => setConfirmDecision("REJECTED")}
                      >
                        <XCircle className="mr-1.5 size-4" />
                        {pick(locale, "প্রত্যাখ্যান", "Reject")}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-xl border border-border bg-card p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <Lock className="size-4 text-muted-foreground" />
                  {pick(locale, "অভ্যন্তরীণ নোট (শুধু অ্যাডমিন)", "Internal Notes (Admin Only)")}
                </h2>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {pick(
                    locale,
                    "এই নোটগুলো আবেদনকারী দেখতে পাবেন না।",
                    "Never visible to applicants.",
                  )}
                </p>
                {canReview && (
                  <div className="mt-3 space-y-2">
                    <Textarea
                      rows={3}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder={pick(locale, "অভ্যন্তরীণ মন্তব্য লিখুন...", "Add an internal note...")}
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={noteMut.isPending || !noteText.trim()}
                      onClick={() => noteMut.mutate(noteText.trim())}
                      className="w-full"
                    >
                      <Send className="mr-1.5 size-3.5" />
                      {pick(locale, "নোট সংরক্ষণ", "Save Note")}
                    </Button>
                  </div>
                )}
                <div className="mt-4 space-y-2">
                  {app.internalNotes.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {pick(locale, "কোনো অভ্যন্তরীণ নোট নেই।", "No internal notes yet.")}
                    </p>
                  ) : (
                    app.internalNotes.map((n) => (
                      <div key={n.id} className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
                        <div className="font-semibold">{n.author.displayName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {formatDate(n.createdAt, locale)}
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap">{n.note}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        <Dialog
          open={Boolean(confirmDecision)}
          onOpenChange={(open) => {
            if (!open) setConfirmDecision(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {confirmDecision === "APPROVED" ? (
                  <ShieldCheck className="size-5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="size-5 text-[#F20D18]" />
                )}
                {confirmDecision === "APPROVED"
                  ? pick(locale, "আবেদন অনুমোদন করবেন?", "Approve Application?")
                  : pick(locale, "আবেদন প্রত্যাখ্যান করবেন?", "Reject Application?")}
              </DialogTitle>
              <DialogDescription>
                {confirmDecision === "APPROVED"
                  ? pick(
                      locale,
                      "অনুমোদন করলে আবেদনকারীর রোল/প্রোফাইল স্বয়ংক্রিয়ভাবে সক্রিয় হবে এবং ইমেইল পাঠানো হবে।",
                      "Approving activates the applicant's role/onboarding profile and sends an approval notification.",
                    )
                  : pick(
                      locale,
                      "প্রত্যাখ্যান করলে আবেদনকারীর কাছে সিদ্ধান্তের বিজ্ঞপ্তি পাঠানো হবে।",
                      "Rejecting notifies the applicant of the decision.",
                    )}
              </DialogDescription>
            </DialogHeader>
            <DialogBody />
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmDecision(null)}>
                {pick(locale, "বাতিল", "Cancel")}
              </Button>
              <Button
                variant={confirmDecision === "APPROVED" ? "primary" : "danger"}
                disabled={statusMut.isPending}
                onClick={() => {
                  if (!confirmDecision) return;
                  statusMut.mutate({
                    status: confirmDecision,
                    applicantMessage: applicantMessage.trim() || null,
                  });
                }}
              >
                {statusMut.isPending
                  ? pick(locale, "প্রক্রিয়াধীন...", "Processing...")
                  : confirmDecision === "APPROVED"
                    ? pick(locale, "হ্যাঁ, অনুমোদন করুন", "Yes, Approve")
                    : pick(locale, "হ্যাঁ, প্রত্যাখ্যান করুন", "Yes, Reject")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AdminPage>
    </AreaGate>
  );
}
