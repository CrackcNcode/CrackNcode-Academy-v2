"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTitle, EmptyState, Input, Select, Skeleton, toast } from "@open-lms/ui";
import type { RoleDto } from "@open-lms/types";
import { api } from "@/lib/api";
import { shortDate } from "@/lib/admin-ops";
import { errorMessage } from "@/lib/errors";
import { AdminPage, AreaGate, useAdminSession } from "../shell";

export function RolesManagementPage() {
  return (
    <AreaGate area="roles">
      <RolesInner />
    </AreaGate>
  );
}

function RolesInner() {
  const viewer = useAdminSession();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<null | { mode: "create" } | { mode: "edit"; role: RoleDto }>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleDto | null>(null);
  const [busy, setBusy] = useState(false);

  const rolesQ = useQuery({ queryKey: ["admin", "rbac-roles"], queryFn: () => api().admin.roles() });
  const deptsQ = useQuery({ queryKey: ["admin", "org-departments"], queryFn: () => api().admin.departments() });

  const refresh = () => void qc.invalidateQueries({ queryKey: ["admin", "rbac-roles"] });

  const filtered = (rolesQ.data ?? []).filter(
    (r) =>
      !search.trim() ||
      r.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      r.slug.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const duplicate = async (role: RoleDto) => {
    try {
      await api().admin.duplicateRole(role.id, { name: `${role.name} Copy` });
      toast.success({ title: `Duplicated ${role.name}` });
      refresh();
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api().admin.deleteRole(deleteTarget.id);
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
      title="Role Management"
      description="Create unlimited custom roles dynamically, duplicate existing roles, and assign them to departments."
      actions={
        viewer.canPerm("roles.create") || viewer.canPerm("roles.manage") ? (
          <Button onClick={() => setModal({ mode: "create" })} data-testid="create-role-btn">
            <Plus /> Create role
          </Button>
        ) : null
      }
      filters={
        <div className="max-w-sm">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search roles by name or slug..." />
        </div>
      }
      testId="admin-roles-management"
    >
      {rolesQ.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-44 rounded-card" />
          ))}
        </div>
      ) : !filtered.length ? (
        <EmptyState compact icon={<ShieldCheck />} title="No matching roles" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((r) => (
            <div key={r.id} className="flex flex-col justify-between rounded-card border border-border bg-card p-5 shadow-card">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="size-3 rounded-full shrink-0" style={{ backgroundColor: r.color }} />
                    <div>
                      <h3 className="font-display text-[16px] font-bold text-foreground">{r.name}</h3>
                      <p className="font-mono text-[11.5px] text-muted-foreground">{r.slug}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {r.isSystem ? (
                      <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary">System</span>
                    ) : null}
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${r.status === "ACTIVE" ? "bg-success-soft text-success-soft-foreground" : "bg-muted text-muted-foreground"}`}>
                      {r.status}
                    </span>
                  </div>
                </div>
                <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">{r.description || "No description provided."}</p>
                <div className="mt-4 flex flex-wrap gap-3 text-[12px] text-muted-foreground">
                  <span>{r.userCount} users</span>
                  <span>·</span>
                  <span>{r.slug === "super_admin" ? "All permissions" : `${r.permissionKeys.length} permissions`}</span>
                  {r.departmentName ? (
                    <>
                      <span>·</span>
                      <span>{r.departmentName}</span>
                    </>
                  ) : null}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <span className="text-[11.5px] text-subtle-foreground">Updated {shortDate(r.updatedAt)}</span>
                <div className="flex items-center gap-1">
                  <Button asChild size="sm" variant="ghost" title="Edit permissions">
                    <Link href={`/admin/permissions?role=${encodeURIComponent(r.id)}`}>
                      <KeyRound className="size-4" />
                    </Link>
                  </Button>
                  {r.slug !== "super_admin" ? (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => setModal({ mode: "edit", role: r })} title="Edit role">
                        <Pencil className="size-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void duplicate(r)} title="Duplicate role">
                        <Copy className="size-4" />
                      </Button>
                      {!r.isSystem ? (
                        <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(r)} title="Delete role">
                          <Trash2 className="size-4 text-danger" />
                        </Button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal ? (
        <RoleModal
          mode={modal.mode}
          role={modal.mode === "edit" ? modal.role : undefined}
          departments={deptsQ.data ?? []}
          onClose={() => setModal(null)}
          onSaved={refresh}
        />
      ) : null}

      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="max-w-md p-6">
          <DialogTitle className="font-display text-lg font-bold">Delete role &ldquo;{deleteTarget?.name}&rdquo;?</DialogTitle>
          <p className="mt-2 text-sm text-muted-foreground">Custom roles can only be deleted when no users are assigned to them.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={() => void confirmDelete()}>Delete</Button>
          </div>
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}

function RoleModal({
  mode, role, departments, onClose, onSaved,
}: {
  mode: "create" | "edit";
  role?: RoleDto;
  departments: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [color, setColor] = useState(role?.color ?? "#6366f1");
  const [departmentId, setDepartmentId] = useState(role?.departmentId ?? "");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">(role?.status ?? "ACTIVE");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "create") {
        await api().admin.createRole({ name, description: description || null, color, departmentId: departmentId || null });
        toast.success({ title: "Role created" });
      } else if (role) {
        await api().admin.updateRole(role.id, { name, description: description || null, color, departmentId: departmentId || null, status });
        toast.success({ title: "Role updated" });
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
        <DialogTitle className="font-display text-lg font-bold">{mode === "create" ? "Create custom role" : `Edit ${role?.name}`}</DialogTitle>
        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-3.5">
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Role name</label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Marketing Manager" required className="mt-1" />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Description</label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does this role manage?" className="mt-1" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Label color</label>
              <div className="mt-1 flex items-center gap-2">
                <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-12 rounded border border-border bg-card p-1" />
                <Input value={color} onChange={(e) => setColor(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Department</label>
              <Select
                value={departmentId || "none"}
                onValueChange={(v) => setDepartmentId(v === "none" ? "" : v)}
                options={[{ value: "none", label: "Platform-wide" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
                aria-label="Department"
                className="mt-1"
              />
            </div>
          </div>
          {mode === "edit" ? (
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Status</label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as "ACTIVE" | "INACTIVE")}
                options={[{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }]}
                aria-label="Status"
                className="mt-1"
              />
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>{mode === "create" ? "Create role" : "Save changes"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
