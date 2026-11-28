"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckSquare, Copy, History, Plus, Save, Square } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTitle, Input, Select, Skeleton, toast } from "@open-lms/ui";
import type { PermissionDto } from "@open-lms/types";
import { api } from "@/lib/api";
import { shortDate } from "@/lib/admin-ops";
import { errorMessage } from "@/lib/errors";
import { AdminPage, AreaGate, useAdminSession, useUrlState } from "../shell";

export function PermissionsManagementPage() {
  return (
    <AreaGate area="permissions">
      <PermissionsInner />
    </AreaGate>
  );
}

function PermissionsInner() {
  const viewer = useAdminSession();
  const url = useUrlState();
  const qc = useQueryClient();

  const rolesQ = useQuery({ queryKey: ["admin", "rbac-roles"], queryFn: () => api().admin.roles() });
  const permsQ = useQuery({ queryKey: ["admin", "rbac-permissions"], queryFn: () => api().admin.permissions() });

  const roles = rolesQ.data ?? [];
  const selectedRoleId = url.get("role") || roles.find((r) => r.slug !== "super_admin")?.id || roles[0]?.id || "";
  const selectedRole = roles.find((r) => r.id === selectedRoleId);

  const historyQ = useQuery({
    queryKey: ["admin", "rbac-history", selectedRoleId],
    queryFn: () => api().admin.permissionHistory(selectedRoleId),
    enabled: !!selectedRoleId,
  });

  const [draft, setDraft] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [copySourceId, setCopySourceId] = useState("");
  const [newPermOpen, setNewPermOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (selectedRole) setDraft(selectedRole.permissionKeys);
  }, [selectedRole]);

  const grouped = useMemo(() => {
    const term = search.trim().toLowerCase();
    const map = new Map<string, PermissionDto[]>();
    for (const p of permsQ.data ?? []) {
      if (term && !p.key.toLowerCase().includes(term) && !(p.description ?? "").toLowerCase().includes(term)) continue;
      const list = map.get(p.module) ?? [];
      list.push(p);
      map.set(p.module, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [permsQ.data, search]);

  const allKeys = useMemo(() => (permsQ.data ?? []).map((p) => p.key), [permsQ.data]);
  const draftSet = useMemo(() => new Set(draft), [draft]);
  const isProtectedSuper = selectedRole?.slug === "super_admin";

  const toggle = (key: string) => {
    if (isProtectedSuper) return;
    setDraft((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const toggleModule = (perms: PermissionDto[]) => {
    if (isProtectedSuper) return;
    const keys = perms.map((p) => p.key);
    const allSelected = keys.every((k) => draftSet.has(k));
    if (allSelected) {
      setDraft((prev) => prev.filter((k) => !keys.includes(k)));
    } else {
      setDraft((prev) => [...new Set([...prev, ...keys])]);
    }
  };

  const saveChanges = async () => {
    if (!selectedRole) return;
    setBusy(true);
    try {
      await api().admin.setRolePermissions(selectedRole.id, { permissionKeys: draft, note: note.trim() || undefined });
      toast.success({ title: `Saved permissions for ${selectedRole.name}` });
      setNote("");
      void qc.invalidateQueries({ queryKey: ["admin", "rbac-roles"] });
      void qc.invalidateQueries({ queryKey: ["admin", "rbac-history", selectedRole.id] });
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const copyFrom = async () => {
    if (!selectedRole || !copySourceId) return;
    setBusy(true);
    try {
      const updated = await api().admin.copyRolePermissions(selectedRole.id, copySourceId);
      setDraft(updated.permissionKeys);
      toast.success({ title: "Copied permissions and updated role" });
      void qc.invalidateQueries({ queryKey: ["admin", "rbac-roles"] });
      void qc.invalidateQueries({ queryKey: ["admin", "rbac-history", selectedRole.id] });
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminPage
      title="Permission Management"
      description="Configure granular module permissions per role with full audit history and immediate session refresh."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {viewer.isSuperAdmin ? (
            <Button variant="outline" onClick={() => setNewPermOpen(true)}>
              <Plus /> New permission
            </Button>
          ) : null}
          {!isProtectedSuper && selectedRole ? (
            <Button loading={busy} onClick={() => void saveChanges()} data-testid="save-permissions-btn">
              <Save /> Save changes
            </Button>
          ) : null}
        </div>
      }
      testId="admin-permissions-management"
    >
      <div className="space-y-6">
        {/* Controls bar */}
        <div className="flex flex-wrap items-end gap-3 rounded-card border border-border bg-card p-4">
          <div className="min-w-[210px] flex-1">
            <label className="text-xs font-semibold text-muted-foreground">Target Role</label>
            <Select
              value={selectedRoleId}
              onValueChange={(v) => url.set({ role: v })}
              options={roles.map((r) => ({ value: r.id, label: `${r.name} (${r.slug})` }))}
              aria-label="Target role"
              className="mt-1"
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="text-xs font-semibold text-muted-foreground">Search permissions</label>
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter module or action..." className="mt-1" />
          </div>
          {!isProtectedSuper ? (
            <>
              <div className="min-w-[200px]">
                <label className="text-xs font-semibold text-muted-foreground">Copy from role</label>
                <div className="mt-1 flex gap-1.5">
                  <Select
                    value={copySourceId || "pick"}
                    onValueChange={(v) => setCopySourceId(v === "pick" ? "" : v)}
                    options={[{ value: "pick", label: "Choose role..." }, ...roles.filter((r) => r.id !== selectedRoleId).map((r) => ({ value: r.id, label: r.name }))]}
                    aria-label="Copy source role"
                  />
                  <Button variant="outline" size="sm" disabled={!copySourceId || busy} onClick={() => void copyFrom()} title="Copy permissions">
                    <Copy className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setDraft(allKeys)}>
                  <CheckSquare className="size-4" /> Select All
                </Button>
                <Button variant="outline" size="sm" onClick={() => setDraft([])}>
                  <Square className="size-4" /> Deselect All
                </Button>
              </div>
            </>
          ) : null}
        </div>

        {isProtectedSuper ? (
          <div className="rounded-card border border-primary/30 bg-primary-soft p-4 text-sm text-primary-soft-foreground">
            <strong>Super Admin</strong> automatically holds full access to every existing and future module. Its permissions cannot be restricted.
          </div>
        ) : (
          <div className="max-w-lg">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional change note for permission audit history..." />
          </div>
        )}

        {/* Module-wise Permission Matrix */}
        {permsQ.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {grouped.map(([mod, perms]) => {
              const allOn = isProtectedSuper || perms.every((p) => draftSet.has(p.key));
              return (
                <div key={mod} className="rounded-card border border-border bg-card p-4 shadow-card">
                  <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
                    <h3 className="font-display text-[15px] font-bold uppercase tracking-wider text-foreground">{mod}</h3>
                    {!isProtectedSuper ? (
                      <button type="button" onClick={() => toggleModule(perms)} className="text-xs font-semibold text-primary hover:underline">
                        {allOn ? "Clear module" : "Select all"}
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {perms.map((p) => {
                      const on = isProtectedSuper || draftSet.has(p.key);
                      return (
                        <label
                          key={p.id}
                          title={p.description ?? p.key}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[13px] font-medium transition-colors ${
                            isProtectedSuper ? "cursor-not-allowed opacity-80" : "cursor-pointer hover:bg-ground-2/70"
                          } ${on ? "border-primary/40 bg-primary-soft/50 text-foreground" : "border-border text-muted-foreground"}`}
                        >
                          <input type="checkbox" checked={on} disabled={isProtectedSuper} onChange={() => toggle(p.key)} />
                          <span className="capitalize">{p.action}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Permission Change History */}
        <div className="rounded-card border border-border bg-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <History className="size-4 text-primary" />
            <h3 className="font-display text-[15px] font-bold">Permission Change History</h3>
          </div>
          {!historyQ.data?.length ? (
            <p className="text-sm text-muted-foreground">No recorded permission changes for this role yet.</p>
          ) : (
            <ul className="divide-y divide-border text-[13px]">
              {historyQ.data.map((h) => (
                <li key={h.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{h.actor?.displayName ?? "System"}</span>
                    <span className="text-xs text-muted-foreground">{shortDate(h.createdAt)}</span>
                  </div>
                  {h.note ? <p className="text-xs text-muted-foreground">Note: {h.note}</p> : null}
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {h.addedKeys.map((k) => (
                      <span key={`+${k}`} className="rounded bg-success-soft px-1.5 py-0.5 font-mono text-[11px] text-success-soft-foreground">+{k}</span>
                    ))}
                    {h.removedKeys.map((k) => (
                      <span key={`-${k}`} className="rounded bg-danger-soft px-1.5 py-0.5 font-mono text-[11px] text-danger-soft-foreground">-{k}</span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <CreatePermissionDialog
        open={newPermOpen}
        onClose={() => setNewPermOpen(false)}
        onCreated={() => void qc.invalidateQueries({ queryKey: ["admin", "rbac-permissions"] })}
      />
    </AdminPage>
  );
}

function CreatePermissionDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [mod, setMod] = useState("");
  const [action, setAction] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api().admin.createPermission({ module: mod, action, description: description || undefined });
      toast.success({ title: `Created ${mod}.${action}` });
      setMod("");
      setAction("");
      setDescription("");
      onCreated();
      onClose();
    } catch (err) {
      toast.error({ title: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md p-6">
        <DialogTitle className="font-display text-lg font-bold">Create dynamic permission</DialogTitle>
        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Module</label>
              <Input value={mod} onChange={(e) => setMod(e.target.value)} placeholder="e.g. affiliates" required className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Action</label>
              <Input value={action} onChange={(e) => setAction(e.target.value)} placeholder="e.g. approve" required className="mt-1" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Description</label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does this permission control?" className="mt-1" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>Create permission</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
