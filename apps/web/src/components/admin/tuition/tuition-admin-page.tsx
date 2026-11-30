"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TuitionPostStatus } from "@open-lms/types";
import {
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  Badge,
  Button,
  Input,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  toast,
} from "@open-lms/ui";
import {
  MODE_META,
  POST_STATUS_META,
  formatBdt,
  modeLabel,
  postStatusLabel,
} from "@/components/tuition/tuition-i18n";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";
import { AdminPage, AreaGate, useAdminSession } from "../shell";

export function AdminTuitionPage() {
  const { locale } = useLocale();
  const viewer = useAdminSession();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");

  const canManage = viewer.canPerm("tuition.manage");
  const canVerify = viewer.canPerm("tuition.verify");

  const statsQ = useQuery({
    queryKey: ["admin", "tuition", "stats"],
    queryFn: () => api().adminTuition.stats(),
  });

  const postsQ = useQuery({
    queryKey: ["admin", "tuition", "posts", search],
    queryFn: () => api().adminTuition.posts({ q: search.trim() || undefined, limit: 50 }),
  });

  const tutorsQ = useQuery({
    queryKey: ["admin", "tuition", "tutors", search],
    queryFn: () => api().adminTuition.tutors({ q: search.trim() || undefined, limit: 50 }),
  });

  function refresh() {
    void qc.invalidateQueries({ queryKey: ["admin", "tuition"] });
    void qc.invalidateQueries({ queryKey: ["tuition"] });
  }

  const modPostMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TuitionPostStatus }) =>
      api().adminTuition.moderatePost(id, status),
    onSuccess: () => {
      toast.success(pick(locale, "টিউশন পোস্ট আপডেট হয়েছে", "Tuition post updated"));
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, locale)),
  });

  const updateTutorMut = useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: { isVerified?: boolean; status?: "ACTIVE" | "SUSPENDED" };
    }) => api().adminTuition.updateTutor(id, body),
    onSuccess: () => {
      toast.success(pick(locale, "টিউটর প্রোফাইল আপডেট হয়েছে", "Tutor profile updated"));
      refresh();
    },
    onError: (err) => toast.error(errorMessage(err, locale)),
  });

  const stats = statsQ.data;
  const posts = postsQ.data?.items ?? [];
  const tutors = tutorsQ.data?.items ?? [];

  return (
    <AreaGate area="tuition">
      <AdminPage
        title={pick(locale, "টিউশন মার্কেটপ্লেস", "Tuition Marketplace")}
        description={pick(
          locale,
          "টিউশন পোস্ট মডারেশন এবং টিউটর যাচাইকরণ পরিচালনা করুন।",
          "Moderate guardian tuition requests and verify tutor marketplace profiles.",
        )}
        filters={
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={pick(locale, "পোস্ট, অভিভাবক বা টিউটর খুঁজুন...", "Search posts or tutors...")}
              className="pl-9"
            />
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{pick(locale, "মোট টিউশন পোস্ট", "Total Tuition Posts")}</span>
              <Briefcase className="size-4 text-[#F20D18]" />
            </div>
            <div className="mt-2 text-2xl font-bold">{stats?.totalPosts ?? "—"}</div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{pick(locale, "খোলা টিউশন", "Open Posts")}</span>
              <CheckCircle2 className="size-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-2xl font-bold">{stats?.openPosts ?? "—"}</div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{pick(locale, "সক্রিয় টিউটর", "Active Tutors")}</span>
              <GraduationCap className="size-4 text-[#0865EE]" />
            </div>
            <div className="mt-2 text-2xl font-bold">{stats?.activeTutors ?? "—"}</div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{pick(locale, "যাচাইকৃত টিউটর", "Verified Tutors")}</span>
              <BadgeCheck className="size-4 text-[#0865EE]" />
            </div>
            <div className="mt-2 text-2xl font-bold">{stats?.verifiedTutors ?? "—"}</div>
          </div>
        </div>

        <Tabs defaultValue="posts" className="mt-6 space-y-4">
          <TabsList>
            <TabsTrigger value="posts">
              {pick(locale, "টিউশন পোস্ট", "Tuition Posts")} ({posts.length})
            </TabsTrigger>
            <TabsTrigger value="tutors">
              {pick(locale, "টিউটর যাচাইকরণ", "Tutor Verification")} ({tutors.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="posts">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              {postsQ.isLoading ? (
                <div className="space-y-3 p-4">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : posts.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  {pick(locale, "কোনো টিউশন পোস্ট পাওয়া যায়নি।", "No tuition posts found.")}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">{pick(locale, "কোড", "Code")}</th>
                        <th className="px-4 py-3">{pick(locale, "টিউশন", "Tuition")}</th>
                        <th className="px-4 py-3">{pick(locale, "অভিভাবক", "Guardian")}</th>
                        <th className="px-4 py-3">{pick(locale, "মাধ্যম ও বাজেট", "Mode & Budget")}</th>
                        <th className="px-4 py-3">{pick(locale, "স্ট্যাটাস", "Status")}</th>
                        <th className="px-4 py-3 text-right">{pick(locale, "অ্যাকশন", "Actions")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {posts.map((p) => (
                        <tr key={p.id} className="hover:bg-muted/20">
                          <td className="px-4 py-3 font-mono text-xs">{p.postCode}</td>
                          <td className="px-4 py-3">
                            <div className="font-medium">{p.title}</div>
                            <div className="text-xs text-muted-foreground">
                              {p.academicLevel} · {p.subjects.join(", ")}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="font-medium">{p.guardianName}</div>
                            <div className="text-muted-foreground">{p.contactPhone}</div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <span
                              className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${MODE_META[p.teachingMode].badgeCls}`}
                            >
                              {modeLabel(p.teachingMode, locale)}
                            </span>
                            <div className="mt-1 font-semibold">
                              {formatBdt(p.monthlyBudget, locale)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={POST_STATUS_META[p.status].tone}>
                              {postStatusLabel(p.status, locale)}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {canManage && (
                              <div className="flex justify-end gap-1.5">
                                {p.status !== "OPEN" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={modPostMut.isPending}
                                    onClick={() => modPostMut.mutate({ id: p.id, status: "OPEN" })}
                                  >
                                    {pick(locale, "খুলুন", "Open")}
                                  </Button>
                                )}
                                {p.status === "OPEN" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={modPostMut.isPending}
                                    onClick={() => modPostMut.mutate({ id: p.id, status: "CLOSED" })}
                                  >
                                    {pick(locale, "বন্ধ", "Close")}
                                  </Button>
                                )}
                                {p.status !== "REJECTED" && (
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    disabled={modPostMut.isPending}
                                    onClick={() => modPostMut.mutate({ id: p.id, status: "REJECTED" })}
                                  >
                                    <XCircle className="size-3.5" />
                                  </Button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="tutors">
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              {tutorsQ.isLoading ? (
                <div className="space-y-3 p-4">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : tutors.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  {pick(locale, "কোনো অনুমোদিত টিউটর পাওয়া যায়নি।", "No approved tutors found.")}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/50 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">{pick(locale, "টিউটর", "Tutor")}</th>
                        <th className="px-4 py-3">{pick(locale, "বিষয়সমূহ", "Subjects")}</th>
                        <th className="px-4 py-3">{pick(locale, "যাচাইকরণ", "Verification")}</th>
                        <th className="px-4 py-3">{pick(locale, "স্ট্যাটাস", "Status")}</th>
                        <th className="px-4 py-3 text-right">{pick(locale, "অ্যাকশন", "Actions")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {tutors.map((t) => (
                        <tr key={t.id} className="hover:bg-muted/20">
                          <td className="px-4 py-3">
                            <div className="font-medium">{t.user.displayName}</div>
                            <div className="text-xs text-muted-foreground">
                              {t.qualification ?? "—"}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {t.subjects.length > 0 ? t.subjects.join(", ") : "—"}
                          </td>
                          <td className="px-4 py-3">
                            {t.isVerified ? (
                              <Badge tone="primary">
                                <BadgeCheck className="mr-1 size-3.5" />
                                {pick(locale, "যাচাইকৃত", "Verified")}
                              </Badge>
                            ) : (
                              <Badge tone="neutral">{pick(locale, "সাধারণ", "Standard")}</Badge>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={t.status === "ACTIVE" ? "success" : "danger"}>
                              {t.status}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {(canVerify || canManage) && (
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={updateTutorMut.isPending}
                                  onClick={() =>
                                    updateTutorMut.mutate({
                                      id: t.id,
                                      body: { isVerified: !t.isVerified },
                                    })
                                  }
                                >
                                  <ShieldCheck className="mr-1 size-3.5" />
                                  {t.isVerified
                                    ? pick(locale, "যাচাই সরান", "Unverify")
                                    : pick(locale, "যাচাই করুন", "Verify")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant={t.status === "ACTIVE" ? "danger" : "outline"}
                                  disabled={updateTutorMut.isPending}
                                  onClick={() =>
                                    updateTutorMut.mutate({
                                      id: t.id,
                                      body: {
                                        status: t.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                                      },
                                    })
                                  }
                                >
                                  {t.status === "ACTIVE"
                                    ? pick(locale, "স্থগিত", "Suspend")
                                    : pick(locale, "সক্রিয়", "Activate")}
                                </Button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </AdminPage>
    </AreaGate>
  );
}
