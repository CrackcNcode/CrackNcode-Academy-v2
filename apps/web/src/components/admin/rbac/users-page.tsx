"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Plus, Shield, ShieldAlert, Trash2, UserCheck, UserX } from "lucide-react";
import { Badge, Button, Dialog, DialogContent, DialogTitle, EmptyState, Input, Select, Skeleton, toast } from "@open-lms/ui";
import type { ManagedUserRow, UserStatus } from "@open-lms/types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { STATUS_LABEL } from "@/lib/admin-ops";
import { errorMessage } from "@/lib/errors";
import { shortDate } from "@/lib/admin-ops";
import { AdminPage, AreaGate, FilterBar, useAdminSession } from "../shell";
import { ImpersonateDialog, type ImpersonateTarget } from "./impersonate-dialog";

export function UsersManagementPage() {
  return (
    <AreaGate area="learners">
      <UsersInner />
    </AreaGate>
  );
}

function UsersInner() {
  const viewer = useAdminSession();
  const { user: currentUser } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [roleTarget, setRoleTarget] = useState<ManagedUserRow | null>(null);
  const [impersonateTarget, setImpersonateTarget] = useState<ImpersonateTarget | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ user: ManagedUserRow; action: "SUSPEND" | "ACTIVATE" | "DELETE" } | null>(null);
  const [busy, setBusy] = useState(false);

  const usersQ = useQuery({
    queryKey: ["admin", "rbac-users", search, statusFilter, roleFilter],
    queryFn: () =>
      api().admin.managedUsers({
        q: search.trim() || undefined,
        status: statusFilter === "all" ? undefined : (statusFilter as UserStatus),
        roleId: roleFilter === "all" ? undefined : roleFilter,
      }),
  });
  const rolesQ = useQuery({ queryKey: ["admin", "rbac-roles", "ACTIVE"], queryFn: () => api().admin.roles({ status: "ACTIVE" }) });
  const deptsQ = useQuery({ queryKey: ["admin", "org-departments"], queryFn: () => api().admin.departments(), enabled: viewer.can("departments") || viewer.can("employees") });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin", "rbac-users"] });
    void qc.invalidateQueries({ queryKey: ["admin", "rbac-roles"] });
  };

  const runStatusAction = async () => {
    if (!confirmAction) return;
    setBusy(true);
    try {
      await api().admin.setUserStatus(confirmAction.user.id, confirmAction.action);
      toast.success({ title: `User ${confirmAction.action.toLowerCase()}d` });
      setConfirmAction(null);
      refresh();
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const canCreate = viewer.canPerm("users.create") || viewer.canPerm("users.manage");
  const canAssignRoles = viewer.canPerm("users.assign") || viewer.canPerm("roles.manage");
  const canManage = viewer.canPerm("users.manage") || viewer.canPerm("users.edit");
  const canImpersonate = viewer.isSuperAdmin || viewer.canPerm("users.impersonate");

  return (
    <AdminPage
      title="User Management"
      description="View accounts, assign multiple dynamic roles, and control account status with Super Admin protection."
      actions={
        canCreate ? (
          <Button onClick={() => setCreateOpen(true)} data-testid="create-user-btn">
            <Plus /> Create user
          </Button>
        ) : null
      }
      filters={
        <FilterBar
          tabs={[
            { value: "all", label: "All" },
            { value: "ACTIVE", label: "Active" },
            { value: "SUSPENDED", label: "Suspended" },
            { value: "BANNED", label: "Banned" },
          ]}
          tab={statusFilter}
          onTabChange={setStatusFilter}
          tabsLabel="Status"
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search name, username, or email"
        >
          <Select
            value={roleFilter}
            onValueChange={setRoleFilter}
            options={[{ value: "all", label: "All roles" }, ...(rolesQ.data ?? []).map((r) => ({ value: r.id, label: r.name }))]}
            aria-label="Filter by role"
            className="sm:w-44"
          />
        </FilterBar>
      }
      testId="admin-users-management"
    >
      {usersQ.isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : !usersQ.data?.length ? (
        <EmptyState compact icon={<Shield />} title="No users found" description="Adjust your search or create a new user." />
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-card">
          <table className="w-full text-left text-[13.5px]">
            <thead className="border-b border-border bg-ground-2/60 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">MFA</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {usersQ.data.map((u) => {
                const isTargetSuper = u.role === "SUPER_ADMIN" || u.roles.some((r) => r.slug === "super_admin");
                const protectedFromViewer = isTargetSuper && !viewer.isSuperAdmin;
                return (
                  <tr key={u.id} className="hover:bg-ground-2/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{u.displayName}</p>
                      <p className="text-[12px] text-muted-foreground">
                        {u.email} · @{u.username}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.roles.length ? (
                          u.roles.map((r) => (
                            <span
                              key={r.id}
                              className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11.5px] font-semibold"
                              style={{ borderColor: `${r.color}55`, color: r.color, backgroundColor: `${r.color}14` }}
                            >
                              {r.name}
                            </span>
                          ))
                        ) : (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11.5px] text-muted-foreground">{u.role}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{u.departmentName ?? "—"}</td>
                    <td className="px-4 py-3">
                      <Badge tone={u.status === "ACTIVE" ? "success" : u.status === "SUSPENDED" ? "warning" : "danger"}>
                        {STATUS_LABEL[u.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-muted-foreground">{u.totpEnabled ? "2FA On" : "Off"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{shortDate(u.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {canImpersonate && !isTargetSuper && u.id !== currentUser?.id && u.status !== "BANNED" && u.status !== "DEACTIVATED" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setImpersonateTarget(u)}
                            title="View as User"
                            data-testid={`view-as-user-${u.username}`}
                          >
                            <Eye className="size-3.5" /> View as User
                          </Button>
                        ) : null}
                        {canAssignRoles && !protectedFromViewer ? (
                          <Button size="sm" variant="outline" onClick={() => setRoleTarget(u)}>
                            <Shield /> Roles
                          </Button>
                        ) : null}
                        {canManage && !protectedFromViewer ? (
                          u.status === "ACTIVE" ? (
                            <Button size="sm" variant="ghost" onClick={() => setConfirmAction({ user: u, action: "SUSPEND" })} title="Suspend user">
                              <UserX className="size-4" />
                            </Button>
                          ) : u.status === "SUSPENDED" ? (
                            <Button size="sm" variant="ghost" onClick={() => setConfirmAction({ user: u, action: "ACTIVATE" })} title="Activate user">
                              <UserCheck className="size-4" />
                            </Button>
                          ) : null
                        ) : null}
                        {(viewer.canPerm("users.delete") || viewer.isSuperAdmin) && !protectedFromViewer && u.status !== "DEACTIVATED" ? (
                          <Button size="sm" variant="ghost" onClick={() => setConfirmAction({ user: u, action: "DELETE" })} title="Delete user">
                            <Trash2 className="size-4 text-danger" />
                          </Button>
                        ) : null}
                        {protectedFromViewer ? (
                          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground">
                            <ShieldAlert className="size-3.5 text-primary" /> Protected
                          </span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <CreateUserDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        roles={rolesQ.data ?? []}
        departments={deptsQ.data ?? []}
        isSuperAdmin={viewer.isSuperAdmin}
        onCreated={refresh}
      />

      {roleTarget ? (
        <AssignRolesDialog
          user={roleTarget}
          roles={rolesQ.data ?? []}
          isSuperAdmin={viewer.isSuperAdmin}
          onClose={() => setRoleTarget(null)}
          onSaved={refresh}
        />
      ) : null}

      <ImpersonateDialog target={impersonateTarget} onClose={() => setImpersonateTarget(null)} />

      <Dialog open={!!confirmAction} onOpenChange={(o) => !o && setConfirmAction(null)}>
        <DialogContent className="max-w-md p-6">
          <DialogTitle className="font-display text-lg font-bold">
            {confirmAction?.action === "DELETE"
              ? "Delete user account?"
              : confirmAction?.action === "SUSPEND"
                ? "Suspend user account?"
                : "Activate user account?"}
          </DialogTitle>
          <p className="mt-2 text-sm text-muted-foreground">
            {confirmAction?.action === "DELETE"
              ? `This will anonymise ${confirmAction.user.displayName} and revoke all active sessions.`
              : `Confirm ${confirmAction?.action.toLowerCase()} for ${confirmAction?.user.displayName} (${confirmAction?.user.email}).`}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmAction(null)}>
              Cancel
            </Button>
            <Button variant={confirmAction?.action === "DELETE" ? "danger" : "primary"} loading={busy} onClick={() => void runStatusAction()}>
              Confirm
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}

function CreateUserDialog({
  open, onClose, roles, departments, isSuperAdmin, onCreated,
}: {
  open: boolean;
  onClose: () => void;
  roles: { id: string; slug: string; name: string; color: string; status: string }[];
  departments: { id: string; name: string }[];
  isSuperAdmin: boolean;
  onCreated: () => void;
}) {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [departmentId, setDepartmentId] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [createEmployee, setCreateEmployee] = useState(false);
  const [busy, setBusy] = useState(false);

  const availableRoles = roles.filter((r) => r.status === "ACTIVE" && (isSuperAdmin || r.slug !== "super_admin"));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api().admin.createManagedUser({
        displayName,
        email,
        username,
        password,
        roleIds: selectedRoles,
        departmentId: departmentId || null,
        jobTitle: jobTitle || null,
        createEmployeeProfile: createEmployee,
      });
      toast.success({ title: "User created" });
      setDisplayName("");
      setEmail("");
      setUsername("");
      setPassword("");
      setSelectedRoles([]);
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
      <DialogContent className="max-w-lg p-6">
        <DialogTitle className="font-display text-lg font-bold">Create user account</DialogTitle>
        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Display name</label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Username</label>
              <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="john-doe" required className="mt-1" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Email</label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground">Password (10+ chars)</label>
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={10} required className="mt-1" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Assign roles</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {availableRoles.map((r) => {
                const on = selectedRoles.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRoles((prev) => (on ? prev.filter((x) => x !== r.id) : [...prev, r.id]))}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-ground-2 text-foreground"}`}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={createEmployee} onChange={(e) => setCreateEmployee(e.target.checked)} />
            Also create an Employee profile
          </label>
          {createEmployee ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                value={departmentId || "none"}
                onValueChange={(v) => setDepartmentId(v === "none" ? "" : v)}
                options={[{ value: "none", label: "No department" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
                aria-label="Department"
              />
              <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Job title" />
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Create user
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AssignRolesDialog({
  user, roles, isSuperAdmin, onClose, onSaved,
}: {
  user: ManagedUserRow;
  roles: { id: string; slug: string; name: string; color: string; status: string }[];
  isSuperAdmin: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(user.roles.map((r) => r.id));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await api().admin.setUserRoles(user.id, selected);
      toast.success({ title: "Roles updated & active sessions refreshed" });
      onSaved();
      onClose();
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md p-6">
        <DialogTitle className="font-display text-lg font-bold">Assign roles · {user.displayName}</DialogTitle>
        <p className="mt-1 text-xs text-muted-foreground">Changing roles immediately refreshes the user&apos;s active sessions.</p>
        <div className="mt-4 space-y-2">
          {roles
            .filter((r) => r.status === "ACTIVE" && (isSuperAdmin || r.slug !== "super_admin"))
            .map((r) => {
              const checked = selected.includes(r.id);
              return (
                <label key={r.id} className="flex cursor-pointer items-center justify-between rounded-lg border border-border p-3 hover:bg-ground-2/60">
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                    {r.name}
                  </span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setSelected((prev) => (checked ? prev.filter((x) => x !== r.id) : [...prev, r.id]))}
                  />
                </label>
              );
            })}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Save roles
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
