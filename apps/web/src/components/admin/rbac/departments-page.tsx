"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTitle, EmptyState, Input, Select, Skeleton, toast } from "@open-lms/ui";
import type { DepartmentDto } from "@open-lms/types";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { AdminPage, AreaGate, useAdminSession } from "../shell";

export function DepartmentsManagementPage() {
  return (
    <AreaGate area="departments">
      <DepartmentsInner />
    </AreaGate>
  );
}

function DepartmentsInner() {
  const viewer = useAdminSession();
  const qc = useQueryClient();
  const [modal, setModal] = useState<null | { mode: "create" } | { mode: "edit"; dept: DepartmentDto }>(null);
  const [deleteTarget, setDeleteTarget] = useState<DepartmentDto | null>(null);
  const [busy, setBusy] = useState(false);

  const deptsQ = useQuery({ queryKey: ["admin", "org-departments"], queryFn: () => api().admin.departments() });
  const empsQ = useQuery({ queryKey: ["admin", "org-employees"], queryFn: () => api().admin.employees({}), enabled: viewer.can("employees") });

  const refresh = () => void qc.invalidateQueries({ queryKey: ["admin", "org-departments"] });

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api().admin.deleteDepartment(deleteTarget.id);
      toast.success({ title: `Deleted ${deleteTarget.name}` });
      setDeleteTarget(null);
      refresh();
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminPage
      title="Department Management"
      description="Organize teams, assign department heads, and structure employee workflows."
      actions={
        viewer.canPerm("departments.create") || viewer.canPerm("departments.manage") ? (
          <Button onClick={() => setModal({ mode: "create" })} data-testid="create-department-btn">
            <Plus /> Create department
          </Button>
        ) : null
      }
      testId="admin-departments-management"
    >
      {deptsQ.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-card" />
          ))}
        </div>
      ) : !deptsQ.data?.length ? (
        <EmptyState compact icon={<Building2 />} title="No departments yet" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {deptsQ.data.map((d) => (
            <div key={d.id} className="flex flex-col justify-between rounded-card border border-border bg-card p-5 shadow-card">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-[16px] font-bold text-foreground">{d.name}</h3>
                    <p className="font-mono text-[11.5px] text-muted-foreground">{d.slug}</p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${d.status === "ACTIVE" ? "bg-success-soft text-success-soft-foreground" : "bg-muted text-muted-foreground"}`}>
                    {d.status}
                  </span>
                </div>
                <p className="mt-2.5 text-[13px] text-muted-foreground">{d.description || "No description"}</p>
                <div className="mt-4 text-xs text-muted-foreground space-y-1">
                  <p>Employees: <span className="font-semibold text-foreground">{d.employeeCount}</span></p>
                  <p>Head: <span className="font-semibold text-foreground">{d.headUser?.displayName ?? "Unassigned"}</span></p>
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-1 border-t border-border pt-3">
                <Button size="sm" variant="ghost" onClick={() => setModal({ mode: "edit", dept: d })} title="Edit department">
                  <Pencil className="size-4" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(d)} title="Delete department">
                  <Trash2 className="size-4 text-danger" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal ? (
        <DepartmentModal
          mode={modal.mode}
          dept={modal.mode === "edit" ? modal.dept : undefined}
          employees={empsQ.data ?? []}
          onClose={() => setModal(null)}
          onSaved={refresh}
        />
      ) : null}

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="max-w-md p-6">
          <DialogTitle className="font-display text-lg font-bold">Delete &ldquo;{deleteTarget?.name}&rdquo;?</DialogTitle>
          <p className="mt-2 text-sm text-muted-foreground">Departments with assigned employees must be reassigned before deletion.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={() => void confirmDelete()}>Delete</Button>
          </div>
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}

function DepartmentModal({
  mode, dept, employees, onClose, onSaved,
}: {
  mode: "create" | "edit";
  dept?: DepartmentDto;
  employees: { userId: string; user: { displayName: string } }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(dept?.name ?? "");
  const [description, setDescription] = useState(dept?.description ?? "");
  const [headUserId, setHeadUserId] = useState(dept?.headUser?.id ?? "");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">(dept?.status ?? "ACTIVE");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "create") {
        await api().admin.createDepartment({ name, description: description || null, headUserId: headUserId || null });
        toast.success({ title: "Department created" });
      } else if (dept) {
        await api().admin.updateDepartment(dept.id, { name, description: description || null, headUserId: headUserId || null, status });
        toast.success({ title: "Department updated" });
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error({ title: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md p-6">
        <DialogTitle className="font-display text-lg font-bold">{mode === "create" ? "Create department" : `Edit ${dept?.name}`}</DialogTitle>
        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-3.5">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Department name" required />
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" />
          <Select
            value={headUserId || "none"}
            onValueChange={(v) => setHeadUserId(v === "none" ? "" : v)}
            options={[{ value: "none", label: "No head assigned" }, ...employees.map((e) => ({ value: e.userId, label: e.user.displayName }))]}
            aria-label="Department Head"
          />
          {mode === "edit" ? (
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as "ACTIVE" | "INACTIVE")}
              options={[{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }]}
              aria-label="Status"
            />
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>{mode === "create" ? "Create" : "Save"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
