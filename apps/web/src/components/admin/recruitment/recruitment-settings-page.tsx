"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  APPLICATION_TYPES,
  type ApplicationType,
  type RecruitmentSettingsAdmin,
} from "@open-lms/types";
import { ArrowLeft, Save } from "lucide-react";
import {
  Button,
  Input,
  NativeSelect,
  Skeleton,
  Switch,
  Textarea,
  toast,
} from "@open-lms/ui";
import { roleLabel } from "@/components/join-team/recruitment-i18n";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { pick, useLocale } from "@/lib/i18n";
import { AdminPage, AreaGate, useAdminSession } from "../shell";

type EditableSettings = Omit<RecruitmentSettingsAdmin, "updatedAt">;

export function AdminRecruitmentSettingsPage() {
  const { locale } = useLocale();
  const viewer = useAdminSession();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<EditableSettings | null>(null);

  const settingsQ = useQuery({
    queryKey: ["admin", "recruitment", "settings"],
    queryFn: () => api().adminRecruitment.settings(),
  });

  const empsQ = useQuery({
    queryKey: ["admin", "org-employees"],
    queryFn: () => api().admin.employees({}),
    enabled: viewer.canPerm("recruitment.settings") || viewer.can("employees"),
  });

  useEffect(() => {
    if (settingsQ.data && !draft) {
      const { updatedAt: _u, ...rest } = settingsQ.data;
      setDraft(rest);
    }
  }, [settingsQ.data, draft]);

  const saveMut = useMutation({
    mutationFn: (body: EditableSettings) => api().adminRecruitment.updateSettings(body),
    onSuccess: (updated) => {
      const { updatedAt: _u, ...rest } = updated;
      setDraft(rest);
      toast.success(pick(locale, "সেটিংস সংরক্ষণ করা হয়েছে", "Recruitment settings saved"));
      void qc.invalidateQueries({ queryKey: ["admin", "recruitment", "settings"] });
      void qc.invalidateQueries({ queryKey: ["recruitment", "config"] });
    },
    onError: (err) => {
      toast.error(errorMessage(err, locale));
    },
  });

  const canEdit = viewer.canPerm("recruitment.settings");
  const employees = empsQ.data ?? [];

  function updateType(
    type: ApplicationType,
    patch: Partial<EditableSettings["types"][ApplicationType]>,
  ) {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            types: {
              ...prev.types,
              [type]: { ...prev.types[type], ...patch },
            },
          }
        : prev,
    );
  }

  return (
    <AreaGate area="recruitment">
      <AdminPage
        title={pick(locale, "আবেদন সেটিংস", "Recruitment Settings")}
        description={pick(
          locale,
          "টিম আবেদন খোলা/বন্ধ, ভূমিকা-ভিত্তিক নির্দেশনা, ফাইল সীমা এবং স্বয়ংক্রিয় রিভিউয়ার নির্ধারণ করুন।",
          "Configure global application availability, role-specific instructions, file limits, and default reviewers.",
        )}
        actions={
          <div className="flex items-center gap-2">
            <Button asChild variant="outline">
              <Link href="/admin/recruitment">
                <ArrowLeft className="mr-1.5 size-4" />
                {pick(locale, "আবেদন তালিকা", "Applications")}
              </Link>
            </Button>
            {canEdit && draft && (
              <Button
                type="button"
                disabled={saveMut.isPending}
                onClick={() => saveMut.mutate(draft)}
              >
                <Save className="mr-1.5 size-4" />
                {saveMut.isPending
                  ? pick(locale, "সংরক্ষণ হচ্ছে...", "Saving...")
                  : pick(locale, "সেটিংস সংরক্ষণ", "Save Settings")}
              </Button>
            )}
          </div>
        }
      >
        {settingsQ.isLoading || !draft ? (
          <div className="space-y-4">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="rounded-xl border border-border bg-card p-5">
              <h2 className="text-sm font-semibold">
                {pick(locale, "সাধারণ সেটিংস", "Global Settings")}
              </h2>
              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div>
                    <div className="text-sm font-medium">
                      {pick(locale, "আবেদন গ্রহণ চালু", "Applications Open")}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {pick(
                        locale,
                        "বন্ধ করলে নতুন আবেদন জমা দেওয়া যাবে না।",
                        "Disable to temporarily pause all new submissions.",
                      )}
                    </div>
                  </div>
                  <Switch
                    checked={draft.applicationsOpen}
                    disabled={!canEdit}
                    onCheckedChange={(v) =>
                      setDraft((p) => (p ? { ...p, applicationsOpen: v } : p))
                    }
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div>
                    <div className="text-sm font-medium">
                      {pick(locale, "স্ট্যাটাস পরিবর্তনে ইমেইল", "Notify on Status Change")}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {pick(
                        locale,
                        "স্ট্যাটাস আপডেট হলে আবেদনকারীকে ইমেইল পাঠান।",
                        "Send automated email notifications when status changes.",
                      )}
                    </div>
                  </div>
                  <Switch
                    checked={draft.notifyOnStatusChange}
                    disabled={!canEdit}
                    onCheckedChange={(v) =>
                      setDraft((p) => (p ? { ...p, notifyOnStatusChange: v } : p))
                    }
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    {pick(locale, "সর্বোচ্চ ফাইল সাইজ (MB)", "Max File Size (MB)")}
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    disabled={!canEdit}
                    className="mt-1.5"
                    value={Math.round(draft.maxFileSizeBytes / (1024 * 1024))}
                    onChange={(e) => {
                      const mb = Math.max(1, Math.min(50, Number(e.target.value) || 5));
                      setDraft((p) =>
                        p ? { ...p, maxFileSizeBytes: mb * 1024 * 1024 } : p,
                      );
                    }}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    {pick(
                      locale,
                      "অনুমোদিত ফাইল এক্সটেনশন (কমা-বিভক্ত)",
                      "Accepted File Types (comma-separated)",
                    )}
                  </label>
                  <Input
                    disabled={!canEdit}
                    className="mt-1.5"
                    value={draft.acceptedFileTypes.join(", ")}
                    onChange={(e) => {
                      const types = e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean);
                      setDraft((p) => (p ? { ...p, acceptedFileTypes: types } : p));
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {APPLICATION_TYPES.map((type) => {
                const cfg = draft.types[type];
                return (
                  <div key={type} className="rounded-xl border border-border bg-card p-5">
                    <div className="flex items-center justify-between border-b border-border pb-3">
                      <h3 className="font-semibold">{roleLabel(type, locale)}</h3>
                      <div className="flex items-center gap-4 text-xs">
                        <label className="flex items-center gap-2">
                          <span>{pick(locale, "সক্রিয়", "Enabled")}</span>
                          <Switch
                            checked={cfg.enabled}
                            disabled={!canEdit}
                            onCheckedChange={(v) => updateType(type, { enabled: v })}
                          />
                        </label>
                        <label className="flex items-center gap-2">
                          <span>{pick(locale, "ইন্টারভিউ", "Interview")}</span>
                          <Switch
                            checked={cfg.requireInterview}
                            disabled={!canEdit}
                            onCheckedChange={(v) => updateType(type, { requireInterview: v })}
                          />
                        </label>
                      </div>
                    </div>

                    <div className="mt-4 space-y-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">
                          {pick(locale, "ডিফল্ট রিভিউয়ার", "Default Reviewer")}
                        </label>
                        <NativeSelect
                          className="mt-1"
                          disabled={!canEdit}
                          value={cfg.defaultReviewerId ?? ""}
                          onChange={(e) =>
                            updateType(type, {
                              defaultReviewerId: e.target.value ? e.target.value : null,
                            })
                          }
                        >
                          <option value="">{pick(locale, "কেউ নয়", "None")}</option>
                          {employees.map((emp) => (
                            <option key={emp.userId} value={emp.userId}>
                              {emp.user.displayName}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground">
                          {pick(locale, "নির্দেশনা (ইংরেজি)", "Instructions (English)")}
                        </label>
                        <Textarea
                          rows={2}
                          disabled={!canEdit}
                          className="mt-1"
                          value={cfg.instructions}
                          onChange={(e) => updateType(type, { instructions: e.target.value })}
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground">
                          {pick(locale, "নির্দেশনা (বাংলা)", "Instructions (Bangla)")}
                        </label>
                        <Textarea
                          rows={2}
                          disabled={!canEdit}
                          className="mt-1"
                          value={cfg.instructionsBn}
                          onChange={(e) => updateType(type, { instructionsBn: e.target.value })}
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground">
                          {pick(locale, "জমা পরবর্তী বার্তা (ইংরেজি)", "Confirmation Message (English)")}
                        </label>
                        <Textarea
                          rows={2}
                          disabled={!canEdit}
                          className="mt-1"
                          value={cfg.confirmationMessage}
                          onChange={(e) =>
                            updateType(type, { confirmationMessage: e.target.value })
                          }
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground">
                          {pick(locale, "জমা পরবর্তী বার্তা (বাংলা)", "Confirmation Message (Bangla)")}
                        </label>
                        <Textarea
                          rows={2}
                          disabled={!canEdit}
                          className="mt-1"
                          value={cfg.confirmationMessageBn}
                          onChange={(e) =>
                            updateType(type, { confirmationMessageBn: e.target.value })
                          }
                        />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground">
                          {pick(
                            locale,
                            "আবশ্যিক ফিল্ড (কমা-বিভক্ত)",
                            "Required Fields (comma-separated)",
                          )}
                        </label>
                        <Input
                          disabled={!canEdit}
                          className="mt-1"
                          value={cfg.requiredFields.join(", ")}
                          onChange={(e) =>
                            updateType(type, {
                              requiredFields: e.target.value
                                .split(",")
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </AdminPage>
    </AreaGate>
  );
}
