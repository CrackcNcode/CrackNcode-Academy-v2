"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { ApplicationStatus, ApplicationType } from "@open-lms/types";
import {
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Search,
  Settings2,
  UserCheck,
  XCircle,
} from "lucide-react";
import { Badge, Button, Input, NativeSelect, Skeleton, toast } from "@open-lms/ui";
import {
  ROLE_META,
  STATUS_META,
  roleLabel,
  statusLabel,
} from "@/components/join-team/recruitment-i18n";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";
import { AdminPage, AreaGate, FilterBar, useAdminSession } from "../shell";

type QuickTab =
  | "all"
  | "TUTOR"
  | "INSTRUCTOR"
  | "AFFILIATE"
  | "CAMPUS_AMBASSADOR"
  | "SHORTLISTED"
  | "APPROVED"
  | "REJECTED";

const PAGE_SIZE = 25;

function statusTone(tone: "neutral" | "primary" | "success" | "warning" | "danger") {
  return tone;
}

function formatDate(iso: string | null | undefined, locale: "bn" | "en") {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
      dateStyle: "medium",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminRecruitmentPage() {
  const { locale } = useLocale();
  const viewer = useAdminSession();
  const [tab, setTab] = useState<QuickTab>("all");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);

  const derivedType: ApplicationType | undefined =
    tab === "TUTOR" || tab === "INSTRUCTOR" || tab === "AFFILIATE" || tab === "CAMPUS_AMBASSADOR"
      ? tab
      : undefined;

  const derivedStatus: ApplicationStatus | undefined =
    tab === "SHORTLISTED" || tab === "APPROVED" || tab === "REJECTED"
      ? tab
      : statusFilter !== "all"
        ? (statusFilter as ApplicationStatus)
        : undefined;

  const statsQ = useQuery({
    queryKey: ["admin", "recruitment", "stats"],
    queryFn: () => api().adminRecruitment.stats(),
  });

  const listQ = useQuery({
    queryKey: [
      "admin",
      "recruitment",
      "list",
      tab,
      search,
      statusFilter,
      fromDate,
      toDate,
      page,
    ],
    queryFn: () =>
      api().adminRecruitment.list({
        q: search.trim() || undefined,
        type: derivedType,
        status: derivedStatus,
        from: fromDate || undefined,
        to: toDate || undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      }),
  });

  async function handleExportCsv() {
    setExporting(true);
    try {
      const blob = await api().adminRecruitment.exportCsv({
        q: search.trim() || undefined,
        type: derivedType,
        status: derivedStatus,
        from: fromDate || undefined,
        to: toDate || undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `crackncode-applications-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(errorMessage(err, locale));
    } finally {
      setExporting(false);
    }
  }

  const stats = statsQ.data;
  const rows = listQ.data?.items ?? [];
  const total = listQ.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <AreaGate area="recruitment">
      <AdminPage
        title={pick(locale, "নিয়োগ ও আবেদন", "Recruitment & Applications")}
        description={pick(
          locale,
          "টিউটর, ইন্সট্রাক্টর, অ্যাফিলিয়েট এবং ক্যাম্পাস অ্যাম্বাসেডর আবেদন পর্যালোচনা ও অনুমোদন করুন।",
          "Review, shortlist, interview, and onboard Tutor, Instructor, Affiliate, and Campus Ambassador applicants.",
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={exporting}
              onClick={handleExportCsv}
            >
              <Download className="mr-1.5 size-4" />
              {exporting
                ? pick(locale, "এক্সপোর্ট হচ্ছে...", "Exporting...")
                : pick(locale, "CSV এক্সপোর্ট", "Export CSV")}
            </Button>
            {viewer.canPerm("recruitment.settings") && (
              <Button asChild variant="outline">
                <Link href="/admin/recruitment/settings">
                  <Settings2 className="mr-1.5 size-4" />
                  {pick(locale, "সেটিংস", "Settings")}
                </Link>
              </Button>
            )}
          </div>
        }
        filters={
          <div className="space-y-3">
            <FilterBar
              tabs={[
                { value: "all", label: pick(locale, "সকল", "All") },
                { value: "TUTOR", label: pick(locale, "টিউটর", "Tutor") },
                { value: "INSTRUCTOR", label: pick(locale, "ইন্সট্রাক্টর", "Instructor") },
                { value: "AFFILIATE", label: pick(locale, "অ্যাফিলিয়েট", "Affiliate") },
                { value: "CAMPUS_AMBASSADOR", label: pick(locale, "অ্যাম্বাসেডর", "Ambassador") },
                { value: "SHORTLISTED", label: pick(locale, "শর্টলিস্ট", "Shortlisted") },
                { value: "APPROVED", label: pick(locale, "অনুমোদিত", "Approved") },
                { value: "REJECTED", label: pick(locale, "প্রত্যাখ্যাত", "Rejected") },
              ]}
              tab={tab}
              onTabChange={(v) => {
                setTab(v as QuickTab);
                setPage(0);
              }}
            />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder={pick(
                    locale,
                    "নাম, ইমেইল বা কোড খুঁজুন...",
                    "Search name, email, or code...",
                  )}
                  className="pl-9"
                />
              </div>
              <NativeSelect
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(0);
                }}
                disabled={tab === "SHORTLISTED" || tab === "APPROVED" || tab === "REJECTED"}
              >
                <option value="all">{pick(locale, "সব স্ট্যাটাস", "All Statuses")}</option>
                {(
                  [
                    "SUBMITTED",
                    "UNDER_REVIEW",
                    "SHORTLISTED",
                    "INTERVIEW_SCHEDULED",
                    "INFO_REQUIRED",
                    "APPROVED",
                    "REJECTED",
                    "WITHDRAWN",
                    "DRAFT",
                  ] as ApplicationStatus[]
                ).map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s, locale)}
                  </option>
                ))}
              </NativeSelect>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(0);
                }}
                aria-label={pick(locale, "শুরুর তারিখ", "From date")}
              />
              <Input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(0);
                }}
                aria-label={pick(locale, "শেষ তারিখ", "To date")}
              />
            </div>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{pick(locale, "মোট আবেদন", "Total Applications")}</span>
              <Briefcase className="size-4 text-primary" />
            </div>
            <div className="mt-2 text-2xl font-bold">{stats?.total ?? "—"}</div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{pick(locale, "নতুন / পর্যালোচনাধীন", "Pending Review")}</span>
              <Clock className="size-4 text-[#0865EE]" />
            </div>
            <div className="mt-2 text-2xl font-bold">
              {stats ? stats.submitted + stats.underReview : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{pick(locale, "শর্টলিস্ট ও ইন্টারভিউ", "Shortlist & Interview")}</span>
              <UserCheck className="size-4 text-amber-500" />
            </div>
            <div className="mt-2 text-2xl font-bold">
              {stats ? stats.shortlisted + stats.interviewScheduled : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{pick(locale, "অনুমোদিত", "Approved")}</span>
              <CheckCircle2 className="size-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {stats?.approved ?? "—"}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{pick(locale, "প্রত্যাখ্যাত", "Rejected")}</span>
              <XCircle className="size-4 text-red-500" />
            </div>
            <div className="mt-2 text-2xl font-bold text-red-600 dark:text-red-400">
              {stats?.rejected ?? "—"}
            </div>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-xl border border-border bg-card">
          {listQ.isLoading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Skeleton key={idx} className="h-12 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              {pick(locale, "কোনো আবেদন পাওয়া যায়নি।", "No matching applications found.")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">{pick(locale, "কোড", "Code")}</th>
                    <th className="px-4 py-3">{pick(locale, "আবেদনকারী", "Applicant")}</th>
                    <th className="px-4 py-3">{pick(locale, "ভূমিকা", "Role")}</th>
                    <th className="px-4 py-3">{pick(locale, "স্ট্যাটাস", "Status")}</th>
                    <th className="px-4 py-3">{pick(locale, "রিভিউয়ার", "Reviewer")}</th>
                    <th className="px-4 py-3">{pick(locale, "জমার তারিখ", "Submitted")}</th>
                    <th className="px-4 py-3 text-right">{pick(locale, "অ্যাকশন", "Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => {
                    const roleMeta = ROLE_META[row.type];
                    const stMeta = STATUS_META[row.status];
                    return (
                      <tr key={row.id} className="hover:bg-muted/30">
                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                          {row.applicationCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">{row.fullName}</div>
                          <div className="text-xs text-muted-foreground">{row.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${roleMeta.accentBg} ${roleMeta.accentText}`}
                          >
                            {roleLabel(row.type, locale)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={statusTone(stMeta.tone)}>
                            {statusLabel(row.status, locale)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {row.assignedReviewer?.displayName ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {formatDate(row.submittedAt ?? row.createdAt, locale)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/admin/recruitment/${row.id}`}>
                              {pick(locale, "পর্যালোচনা", "Review")}
                              <ExternalLink className="ml-1.5 size-3.5" />
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                {pick(locale, "পৃষ্ঠা", "Page")} {page + 1} / {totalPages} ({total})
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  {pick(locale, "পূর্ববর্তী", "Previous")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {pick(locale, "পরবর্তী", "Next")}
                </Button>
              </div>
            </div>
          )}
        </div>
      </AdminPage>
    </AreaGate>
  );
}
