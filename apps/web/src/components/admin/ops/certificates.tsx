"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Award, Eye, FileEdit, Layers, Plus, Printer, RefreshCw } from "lucide-react";
import {
  Badge, Button, Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle,
  Field, Input, Select, toast,
} from "@open-lms/ui";
import type { AdminCertificateRow } from "@open-lms/types";
import { api } from "@/lib/api";
import { shortDate } from "@/lib/admin-ops";
import { errorMessage } from "@/lib/errors";
import { usePagedList } from "@/lib/hooks/queries";
import { qk } from "@/lib/query-keys";
import { UserAvatar } from "@/components/common/user-bits";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { CertificateCanvas, createPresetDesign } from "@/components/certificates/certificate-canvas";
import { TemplateBuilder } from "@/components/admin/certificates/template-builder";
import { AdminPage, DataTable, FilterBar, ReasonDialog, pagedTable, useUrlState, type Column } from "../shell";

type CertTab = "issued" | "builder";

export function AdminCertificates() {
  const url = useUrlState();
  const q = url.get("q");
  const tab: CertTab = url.get("tab") === "builder" ? "builder" : "issued";
  const qc = useQueryClient();

  const [revoking, setRevoking] = useState<AdminCertificateRow | null>(null);
  const [restoring, setRestoring] = useState<AdminCertificateRow | null>(null);
  const [reissuing, setReissuing] = useState<AdminCertificateRow | null>(null);
  const [previewing, setPreviewing] = useState<AdminCertificateRow | null>(null);
  const [editing, setEditing] = useState<AdminCertificateRow | null>(null);
  const [issuingOpen, setIssuingOpen] = useState(false);

  // Form states for manual issue & edit
  const [issueUserId, setIssueUserId] = useState("");
  const [issueCourseId, setIssueCourseId] = useState("");
  const [issueTemplateId, setIssueTemplateId] = useState("");
  const [issueLearnerName, setIssueLearnerName] = useState("");
  const [editLearnerName, setEditLearnerName] = useState("");
  const [editCourseTitle, setEditCourseTitle] = useState("");
  const [editTemplateId, setEditTemplateId] = useState("");

  const list = usePagedList<AdminCertificateRow>({
    queryKey: qk.admin.list("certificates", { q }),
    fetchPage: (cursor) => api().admin.certificates({ q: q || undefined, cursor, limit: 30 }),
  });

  const templatesQ = useQuery({
    queryKey: ["admin", "certificate-templates"],
    queryFn: () => api().admin.certificateTemplates(),
  });
  const learnersQ = useQuery({
    queryKey: ["admin", "learners-select"],
    queryFn: () => api().admin.learners({ limit: 50 }),
    enabled: issuingOpen,
  });
  const coursesQ = useQuery({
    queryKey: ["admin", "courses-select"],
    queryFn: () => api().authoring.courses.list({ limit: 50 }),
    enabled: issuingOpen,
  });

  const refresh = () => void qc.invalidateQueries({ queryKey: qk.admin.area("certificates") });

  const restore = useMutation({
    mutationFn: (id: string) => api().admin.restoreCertificate(id),
    onSuccess: () => {
      refresh();
      toast.success({ title: "Certificate restored" });
    },
    onError: (e) => toast.error({ title: errorMessage(e) }),
  });

  const reissue = useMutation({
    mutationFn: (id: string) => api().admin.reissueCertificate(id),
    onSuccess: () => {
      refresh();
      toast.success({ title: "Certificate reissued and PDF regenerated" });
    },
    onError: (e) => toast.error({ title: errorMessage(e) }),
  });

  const issueMut = useMutation({
    mutationFn: () =>
      api().admin.issueCertificate({
        userId: issueUserId,
        courseId: issueCourseId,
        learnerName: issueLearnerName.trim() || undefined,
        templateId: issueTemplateId || undefined,
      }),
    onSuccess: () => {
      setIssuingOpen(false);
      setIssueUserId("");
      setIssueCourseId("");
      setIssueLearnerName("");
      refresh();
      toast.success({ title: "Certificate issued" });
    },
    onError: (e) => toast.error({ title: errorMessage(e) }),
  });

  const editMut = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error("No certificate selected");
      return api().admin.updateCertificate(editing.id, {
        learnerName: editLearnerName.trim() || undefined,
        courseTitle: editCourseTitle.trim() || undefined,
        templateId: editTemplateId || undefined,
      });
    },
    onSuccess: () => {
      setEditing(null);
      refresh();
      toast.success({ title: "Certificate updated and PDF regenerated" });
    },
    onError: (e) => toast.error({ title: errorMessage(e) }),
  });

  const columns = useMemo<Column<AdminCertificateRow>[]>(
    () => [
      {
        key: "learner",
        header: "Learner",
        cell: (r) => (
          <div className="flex min-w-0 items-center gap-3">
            <UserAvatar user={r.learner} size="sm" />
            <div className="min-w-0">
              <p className="truncate font-medium">{r.learnerName}</p>
              <p className="truncate text-[12.5px] text-muted-foreground">{r.learner.email}</p>
            </div>
          </div>
        ),
        className: "min-w-[200px]",
      },
      { key: "course", header: "Course", cell: (r) => <span className="line-clamp-2">{r.courseTitle}</span>, hideBelow: "md" },
      {
        key: "serial",
        header: "Serial",
        cell: (r) => (
          <Link href={`/verify/${encodeURIComponent(r.serial)}`} target="_blank" className="inline-flex items-center gap-1 font-mono text-[13px] text-link hover:underline" data-testid={`cert-verify-${r.serial}`}>
            {r.serial} <ArrowUpRight className="size-3" aria-hidden />
            <span className="sr-only">(opens the public verify page)</span>
          </Link>
        ),
      },
      { key: "issued", header: "Issued", align: "right", cell: (r) => shortDate(r.issuedAt), sortValue: (r) => r.issuedAt, hideBelow: "sm" },
      {
        key: "state",
        header: <span className="sr-only">Status and actions</span>,
        align: "right",
        cell: (r) => (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => setPreviewing(r)} title="Preview & Print">
              <Eye className="size-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditing(r);
                setEditLearnerName(r.learnerName);
                setEditCourseTitle(r.courseTitle);
                setEditTemplateId(r.templateId ?? "");
              }}
              title="Edit Certificate"
            >
              <FileEdit className="size-3.5" />
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReissuing(r)} title="Reissue PDF">
              <RefreshCw className="size-3.5" />
            </Button>
            {r.revokedAt ? (
              <>
                <Badge tone="danger" title={r.revokedReason ?? undefined}>Revoked</Badge>
                <Button size="sm" variant="ghost" onClick={() => setRestoring(r)} data-testid="cert-restore">
                  Restore
                </Button>
              </>
            ) : (
              <Button size="sm" variant="danger-ghost" onClick={() => setRevoking(r)} data-testid="cert-revoke">
                Revoke
              </Button>
            )}
          </div>
        ),
      },
    ],
    [],
  );

  const templateOptions = (templatesQ.data ?? []).map((t) => ({
    value: t.id,
    label: `${t.name}${t.isDefault ? " (Default)" : ""}`,
  }));

  return (
    <AdminPage
      title="Certificates & Builder"
      description="Design custom certificate templates with drag-and-drop placeholders, or issue, edit, reissue, and revoke student certificates."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-ground-2 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => url.set({ tab: undefined })}
              className={`rounded-md px-3 py-1.5 transition-colors ${tab === "issued" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Award className="mr-1.5 inline size-3.5" /> Issued Certificates
            </button>
            <button
              type="button"
              onClick={() => url.set({ tab: "builder" })}
              className={`rounded-md px-3 py-1.5 transition-colors ${tab === "builder" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Layers className="mr-1.5 inline size-3.5" /> Templates & Builder
            </button>
          </div>
          {tab === "issued" ? (
            <Button size="sm" onClick={() => setIssuingOpen(true)}>
              <Plus className="mr-1 size-3.5" /> Issue Certificate
            </Button>
          ) : null}
        </div>
      }
      filters={
        tab === "issued" ? (
          <FilterBar search={q} onSearchChange={(v) => url.set({ q: v })} searchPlaceholder="Search by serial, learner or course" testId="certificates-filter" />
        ) : undefined
      }
      testId="admin-certificates"
    >
      {tab === "builder" ? (
        <TemplateBuilder />
      ) : (
        <>
          <DataTable
            caption="Certificates"
            columns={columns}
            rowKey={(r) => r.id}
            rowTestId={(r) => `cert-row-${r.serial}`}
            empty={{ icon: <Award />, title: q ? "No certificates match" : "No certificates issued yet" }}
            testId="certificates-table"
            {...pagedTable(list)}
          />

          {/* Manual Issue Modal */}
          <Dialog open={issuingOpen} onOpenChange={setIssuingOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Issue Certificate Manually</DialogTitle>
              </DialogHeader>
              <DialogBody className="space-y-3">
                <Field label="Student" htmlFor="issue-user">
                  <Select
                    id="issue-user"
                    value={issueUserId}
                    onValueChange={setIssueUserId}
                    placeholder="Select student..."
                    options={(learnersQ.data?.items ?? []).map((u) => ({ value: u.id, label: `${u.displayName} (${u.email})` }))}
                  />
                </Field>
                <Field label="Course" htmlFor="issue-course">
                  <Select
                    id="issue-course"
                    value={issueCourseId}
                    onValueChange={setIssueCourseId}
                    placeholder="Select course..."
                    options={(coursesQ.data?.items ?? []).map((c) => ({ value: c.id, label: c.title }))}
                  />
                </Field>
                <Field label="Template (optional)" htmlFor="issue-tpl">
                  <Select id="issue-tpl" value={issueTemplateId} onValueChange={setIssueTemplateId} placeholder="Use course / default template" options={templateOptions} />
                </Field>
                <Field label="Custom Student Name (optional)" htmlFor="issue-name">
                  <Input id="issue-name" value={issueLearnerName} onChange={(e) => setIssueLearnerName(e.target.value)} placeholder="Defaults to student's profile name" />
                </Field>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIssuingOpen(false)}>Cancel</Button>
                <Button onClick={() => issueMut.mutate()} disabled={!issueUserId || !issueCourseId} loading={issueMut.isPending}>
                  Issue Certificate
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Edit Modal */}
          <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Edit Certificate {editing?.serial}</DialogTitle>
              </DialogHeader>
              <DialogBody className="space-y-3">
                <Field label="Learner Name" htmlFor="edit-name">
                  <Input id="edit-name" value={editLearnerName} onChange={(e) => setEditLearnerName(e.target.value)} />
                </Field>
                <Field label="Course Title" htmlFor="edit-course">
                  <Input id="edit-course" value={editCourseTitle} onChange={(e) => setEditCourseTitle(e.target.value)} />
                </Field>
                <Field label="Certificate Template" htmlFor="edit-tpl">
                  <Select id="edit-tpl" value={editTemplateId} onValueChange={setEditTemplateId} placeholder="Keep current template" options={templateOptions} />
                </Field>
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                <Button onClick={() => editMut.mutate()} loading={editMut.isPending}>Save & Regenerate PDF</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Live Preview / Print Modal */}
          <Dialog open={!!previewing} onOpenChange={(o) => !o && setPreviewing(null)}>
            <DialogContent className="max-w-4xl">
              <DialogHeader>
                <DialogTitle>Certificate Preview · {previewing?.serial}</DialogTitle>
              </DialogHeader>
              <DialogBody className="flex justify-center overflow-auto bg-muted/30 p-4">
                {previewing ? (
                  <CertificateCanvas
                    design={previewing.templateSnapshot ?? createPresetDesign("MODERN")}
                    widthPt={previewing.widthPt ?? 842}
                    heightPt={previewing.heightPt ?? 595}
                    scale={0.72}
                    data={{
                      studentName: previewing.learnerName,
                      courseName: previewing.courseTitle,
                      issueDate: shortDate(previewing.issuedAt),
                      certificateId: previewing.serial,
                      instructorName: previewing.instructorNames?.join(", ") || "CrackNCode Academic Team",
                      academyName: "CrackNCode Academy",
                      verifyUrl: `${typeof window !== "undefined" ? window.location.origin : ""}/verify/${encodeURIComponent(previewing.serial)}`,
                    }}
                  />
                ) : null}
              </DialogBody>
              <DialogFooter>
                <Button variant="outline" onClick={() => window.print()}>
                  <Printer className="mr-1.5 size-4" /> Print / Save PDF
                </Button>
                <Button onClick={() => setPreviewing(null)}>Close</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <ConfirmDialog
            open={!!reissuing}
            onOpenChange={(o) => !o && setReissuing(null)}
            title={reissuing ? `Reissue certificate ${reissuing.serial}?` : "Reissue certificate"}
            description="Regenerates the PDF with the latest template and restores the certificate if revoked."
            confirmLabel="Reissue"
            onConfirm={() => reissue.mutateAsync(reissuing!.id)}
          />
          <ReasonDialog
            open={!!revoking}
            onOpenChange={(o) => !o && setRevoking(null)}
            title={revoking ? `Revoke certificate ${revoking.serial}?` : "Revoke certificate"}
            description={revoking ? `Issued to ${revoking.learnerName} for ${revoking.courseTitle}. Anyone checking it will see it was revoked, with no reason shown.` : undefined}
            confirmLabel="Revoke certificate"
            destructive
            onConfirm={async ({ reason }) => {
              await api().admin.revokeCertificate(revoking!.id, reason);
              refresh();
              toast.success({ title: "Certificate revoked" });
            }}
            testId="cert-revoke-dialog"
          />
          <ConfirmDialog
            open={!!restoring}
            onOpenChange={(o) => !o && setRestoring(null)}
            title={restoring ? `Restore certificate ${restoring.serial}?` : "Restore certificate"}
            description="It verifies as valid again."
            confirmLabel="Restore"
            onConfirm={() => restore.mutateAsync(restoring!.id)}
            testId="cert-restore-dialog"
          />
        </>
      )}
    </AdminPage>
  );
}
