"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, UserCheck } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTitle, EmptyState, Input, Select, Sheet, SheetContent, Skeleton, toast } from "@open-lms/ui";
import type { EmployeeDto, EmploymentStatus } from "@open-lms/types";
import { api } from "@/lib/api";
import { shortDate } from "@/lib/admin-ops";
import { errorMessage } from "@/lib/errors";
import { AdminPage, AreaGate, FilterBar, useAdminSession } from "../shell";

export function EmployeesManagementPage() {
  return (
    <AreaGate area="employees">
      <EmployeesInner />
    </AreaGate>
  );
}

function EmployeesInner() {
  const viewer = useAdminSession();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [deptFilter, setDeptFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<EmployeeDto | null>(null);

  const empQ = useQuery({
    queryKey: ["admin", "org-employees", search, statusFilter, deptFilter],
    queryFn: () =>
      api().admin.employees({
        q: search.trim() || undefined,
        status: statusFilter === "all" ? undefined : (statusFilter as EmploymentStatus),
        departmentId: deptFilter === "all" ? undefined : deptFilter,
      }),
  });
  const deptsQ = useQuery({ queryKey: ["admin", "org-departments"], queryFn: () => api().admin.departments() });
  const rolesQ = useQuery({ queryKey: ["admin", "rbac-roles"], queryFn: () => api().admin.roles() });

  const refresh = () => void qc.invalidateQueries({ queryKey: ["admin", "org-employees"] });

  return (
    <AdminPage
      title="Employee Management"
      description="Manage employee profiles, departments, roles, and individual task delivery performance."
      actions={
        viewer.canPerm("employees.create") || viewer.canPerm("employees.manage") ? (
          <Button onClick={() => setCreateOpen(true)} data-testid="create-employee-btn">
            <Plus /> Add employee
          </Button>
        ) : null
      }
      filters={
        <FilterBar
          tabs={[
            { value: "all", label: "All" },
            { value: "ACTIVE", label: "Active" },
            { value: "ON_LEAVE", label: "On leave" },
            { value: "TERMINATED", label: "Terminated" },
          ]}
          tab={statusFilter}
          onTabChange={setStatusFilter}
          tabsLabel="Employment"
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search employee name, code, or title..."
        >
          <Select
            value={deptFilter}
            onValueChange={setDeptFilter}
            options={[{ value: "all", label: "All departments" }, ...(deptsQ.data ?? []).map((d) => ({ value: d.id, label: d.name }))]}
            aria-label="Department"
            className="sm:w-44"
          />
        </FilterBar>
      }
      testId="admin-employees-management"
    >
      {empQ.isPending ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : !empQ.data?.length ? (
        <EmptyState compact icon={<UserCheck />} title="No employees found" description="Create an employee profile to assign departments and tasks." />
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-card">
          <table className="w-full text-left text-[13.5px]">
            <thead className="border-b border-border bg-ground-2/60 text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Department / Title</th>
                <th className="px-4 py-3">Roles</th>
                <th className="px-4 py-3">Tasks (Done / Active / Overdue)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {empQ.data.map((e) => (
                <tr key={e.id} className="hover:bg-ground-2/40">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">{e.user.displayName}</p>
                    <p className="text-[12px] text-muted-foreground">{e.user.email}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{e.employeeCode}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{e.departmentName ?? "Unassigned"}</p>
                    <p className="text-[12px] text-muted-foreground">{e.jobTitle ?? "—"}</p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {e.roles.map((r) => (
                        <span
                          key={r.id}
                          className="rounded-full border px-2 py-0.5 text-[11px] font-semibold"
                          style={{ borderColor: `${r.color}55`, color: r.color, backgroundColor: `${r.color}14` }}
                        >
                          {r.name}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    <span className="font-semibold text-success">{e.taskStats.completed}</span>
                    {" / "}
                    <span>{e.taskStats.inProgress}</span>
                    {" / "}
                    <span className={e.taskStats.overdue > 0 ? "font-semibold text-danger" : "text-muted-foreground"}>{e.taskStats.overdue}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11.5px] font-semibold">{e.employmentStatus}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="outline" onClick={() => setDetail(e)}>View profile</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CreateEmployeeDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        departments={deptsQ.data ?? []}
        roles={(rolesQ.data ?? []).filter((r) => viewer.isSuperAdmin || r.slug !== "super_admin")}
        onCreated={refresh}
      />

      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent side="right" className="w-full max-w-lg overflow-y-auto p-6">
          <DialogTitle className="font-display text-xl font-bold">{detail?.user.displayName}</DialogTitle>
          {detail ? (
            <EmployeeProfileBody
              employee={detail}
              departments={deptsQ.data ?? []}
              canEdit={viewer.canPerm("employees.edit") || viewer.canPerm("employees.manage")}
              onUpdated={(next) => {
                setDetail(next);
                refresh();
              }}
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </AdminPage>
  );
}

function EmployeeProfileBody({
  employee, departments, canEdit, onUpdated,
}: {
  employee: EmployeeDto;
  departments: { id: string; name: string }[];
  canEdit: boolean;
  onUpdated: (e: EmployeeDto) => void;
}) {
  const [departmentId, setDepartmentId] = useState(employee.departmentId ?? "");
  const [jobTitle, setJobTitle] = useState(employee.jobTitle ?? "");
  const [status, setStatus] = useState<EmploymentStatus>(employee.employmentStatus);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const updated = await api().admin.updateEmployee(employee.id, {
        departmentId: departmentId || null,
        jobTitle: jobTitle || null,
        employmentStatus: status,
      });
      toast.success({ title: "Employee profile updated" });
      onUpdated(updated);
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 space-y-5 text-sm">
      <div className="rounded-card border border-border bg-ground-2/60 p-4 space-y-1.5">
        <p><span className="text-muted-foreground">Email:</span> {employee.user.email}</p>
        <p><span className="text-muted-foreground">Employee Code:</span> <span className="font-mono">{employee.employeeCode}</span></p>
        <p><span className="text-muted-foreground">Hired:</span> {shortDate(employee.hiredAt)}</p>
        <p><span className="text-muted-foreground">2FA:</span> {employee.user.totpEnabled ? "Enabled" : "Not enabled"}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border p-3 text-center">
          <p className="text-lg font-bold">{employee.taskStats.total}</p>
          <p className="text-xs text-muted-foreground">Total tasks</p>
        </div>
        <div className="rounded-lg border border-border p-3 text-center">
          <p className="text-lg font-bold text-success">{employee.taskStats.completed}</p>
          <p className="text-xs text-muted-foreground">Completed</p>
        </div>
        <div className="rounded-lg border border-border p-3 text-center">
          <p className="text-lg font-bold">{employee.taskStats.inProgress}</p>
          <p className="text-xs text-muted-foreground">Active</p>
        </div>
        <div className="rounded-lg border border-border p-3 text-center">
          <p className="text-lg font-bold text-danger">{employee.taskStats.overdue}</p>
          <p className="text-xs text-muted-foreground">Overdue</p>
        </div>
      </div>

      {canEdit ? (
        <div className="space-y-3 border-t border-border pt-4">
          <h4 className="font-display font-bold">Assignment &amp; Status</h4>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Department</label>
            <Select
              value={departmentId || "none"}
              onValueChange={(v) => setDepartmentId(v === "none" ? "" : v)}
              options={[{ value: "none", label: "Unassigned" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
              aria-label="Department"
              className="mt-1"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Job Title</label>
            <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} className="mt-1" />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground">Employment Status</label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as EmploymentStatus)}
              options={[
                { value: "ACTIVE", label: "ACTIVE" },
                { value: "ON_LEAVE", label: "ON_LEAVE" },
                { value: "TERMINATED", label: "TERMINATED" },
              ]}
              aria-label="Employment Status"
              className="mt-1"
            />
          </div>
          <Button loading={busy} onClick={() => void save()}>Save employee</Button>
        </div>
      ) : null}
    </div>
  );
}

function CreateEmployeeDialog({
  open, onClose, departments, roles, onCreated,
}: {
  open: boolean;
  onClose: () => void;
  departments: { id: string; name: string }[];
  roles: { id: string; name: string }[];
  onCreated: () => void;
}) {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? "");
  const [selectedRoles, setSelectedRoles] = useState<string[]>(["role_employee"]);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api().admin.createEmployee({
        displayName,
        email,
        username,
        password,
        jobTitle: jobTitle || null,
        departmentId: departmentId || null,
        roleIds: selectedRoles,
      });
      toast.success({ title: "Employee created" });
      setDisplayName("");
      setEmail("");
      setUsername("");
      setPassword("");
      setJobTitle("");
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
        <DialogTitle className="font-display text-lg font-bold">Add employee account</DialogTitle>
        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Full name" required />
            <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" required />
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (10+ chars)" minLength={10} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              value={departmentId || "none"}
              onValueChange={(v) => setDepartmentId(v === "none" ? "" : v)}
              options={[{ value: "none", label: "No department" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
              aria-label="Department"
            />
            <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Job title" />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Assign roles</p>
            <div className="flex flex-wrap gap-2">
              {roles.map((r) => {
                const on = selectedRoles.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedRoles((prev) => (on ? prev.filter((x) => x !== r.id) : [...prev, r.id]))}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-primary bg-primary text-white" : "border-border bg-ground-2"}`}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>Create employee</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
