"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CheckSquare, LayoutGrid, List, MessageSquare, Plus, XCircle } from "lucide-react";
import { Button, Dialog, DialogContent, DialogTitle, EmptyState, Input, Select, Sheet, SheetContent, Skeleton, toast } from "@open-lms/ui";
import { TASK_PRIORITIES, type TaskDto, type TaskPriority, type TaskStatus } from "@open-lms/types";
import { api } from "@/lib/api";
import { shortDate } from "@/lib/admin-ops";
import { errorMessage } from "@/lib/errors";
import { AdminPage, AreaGate, FilterBar, useAdminSession } from "../shell";

const PRIORITY_STYLE: Record<TaskPriority, string> = {
  LOW: "bg-muted text-muted-foreground",
  MEDIUM: "bg-brand-blue-soft text-brand-blue",
  HIGH: "bg-warning-soft text-warning-soft-foreground",
  URGENT: "bg-danger-soft text-danger-soft-foreground",
};

const STATUS_STYLE: Record<TaskStatus, string> = {
  PENDING: "bg-muted text-muted-foreground",
  ASSIGNED: "bg-brand-blue-soft text-brand-blue",
  IN_PROGRESS: "bg-primary-soft text-primary-soft-foreground",
  UNDER_REVIEW: "bg-warning-soft text-warning-soft-foreground",
  COMPLETED: "bg-success-soft text-success-soft-foreground",
  REJECTED: "bg-danger-soft text-danger-soft-foreground",
  CANCELLED: "bg-muted text-muted-foreground",
  OVERDUE: "bg-danger text-danger-foreground",
};

export function TasksManagementPage() {
  return (
    <AreaGate area="tasks">
      <TasksInner />
    </AreaGate>
  );
}

function TasksInner() {
  const viewer = useAdminSession();
  const qc = useQueryClient();
  const [view, setView] = useState<"board" | "list">("board");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [activeTask, setActiveTask] = useState<TaskDto | null>(null);

  const tasksQ = useQuery({
    queryKey: ["admin", "tasks", statusFilter, priorityFilter, search],
    queryFn: () =>
      api().admin.tasks({
        status: statusFilter === "all" ? undefined : (statusFilter as TaskStatus),
        priority: priorityFilter === "all" ? undefined : (priorityFilter as TaskPriority),
        q: search.trim() || undefined,
      }),
  });
  const canAssign = viewer.canPerm("tasks.assign") || viewer.canPerm("tasks.manage");
  const empsQ = useQuery({ queryKey: ["admin", "org-employees"], queryFn: () => api().admin.employees({}), enabled: canAssign || viewer.can("employees") });
  const deptsQ = useQuery({ queryKey: ["admin", "org-departments"], queryFn: () => api().admin.departments() });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin", "tasks"] });
    void qc.invalidateQueries({ queryKey: ["admin", "dashboard"] });
  };

  const tasks = tasksQ.data ?? [];
  const boardColumns: TaskStatus[] = ["PENDING", "ASSIGNED", "IN_PROGRESS", "UNDER_REVIEW", "COMPLETED", "OVERDUE"];

  return (
    <AdminPage
      title="Task Management"
      description="Assign tasks across employees and departments, track deadlines, review deliverables, and collaborate via internal comments."
      actions={
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => setView("board")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${view === "board" ? "bg-primary text-white" : "text-muted-foreground"}`}
            >
              <LayoutGrid className="size-3.5" /> Board
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${view === "list" ? "bg-primary text-white" : "text-muted-foreground"}`}
            >
              <List className="size-3.5" /> List
            </button>
          </div>
          {viewer.canPerm("tasks.create") || viewer.canPerm("tasks.manage") ? (
            <Button onClick={() => setCreateOpen(true)} data-testid="create-task-btn">
              <Plus /> New task
            </Button>
          ) : null}
        </div>
      }
      filters={
        <FilterBar
          tabs={[
            { value: "all", label: "All" },
            { value: "ASSIGNED", label: "Assigned" },
            { value: "IN_PROGRESS", label: "In Progress" },
            { value: "UNDER_REVIEW", label: "Under Review" },
            { value: "COMPLETED", label: "Completed" },
            { value: "OVERDUE", label: "Overdue" },
          ]}
          tab={statusFilter}
          onTabChange={setStatusFilter}
          tabsLabel="Task status"
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search tasks..."
        >
          <Select
            value={priorityFilter}
            onValueChange={setPriorityFilter}
            options={[{ value: "all", label: "All priorities" }, ...TASK_PRIORITIES.map((p) => ({ value: p, label: p }))]}
            aria-label="Priority"
            className="sm:w-40"
          />
        </FilterBar>
      }
      testId="admin-tasks-management"
    >
      {tasksQ.isPending ? (
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-card" />
          ))}
        </div>
      ) : !tasks.length ? (
        <EmptyState compact icon={<CheckSquare />} title="No tasks found" description="Create a task or adjust your filters." />
      ) : view === "board" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {boardColumns.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col);
            return (
              <div key={col} className="rounded-card border border-border bg-ground-2/50 p-3.5">
                <div className="mb-3 flex items-center justify-between">
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${STATUS_STYLE[col]}`}>{col.replace("_", " ")}</span>
                  <span className="text-xs font-semibold text-muted-foreground">{colTasks.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">No tasks</p>
                  ) : (
                    colTasks.map((t) => <TaskCard key={t.id} task={t} onClick={() => setActiveTask(t)} />)
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2.5">
          {tasks.map((t) => (
            <TaskCard key={t.id} task={t} onClick={() => setActiveTask(t)} />
          ))}
        </div>
      )}

      <CreateTaskDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        employees={empsQ.data ?? []}
        departments={deptsQ.data ?? []}
        canAssign={canAssign}
        onCreated={refresh}
      />

      <Sheet open={!!activeTask} onOpenChange={(o) => !o && setActiveTask(null)}>
        <SheetContent side="right" className="w-full max-w-lg overflow-y-auto p-6">
          <DialogTitle className="font-display text-xl font-bold">{activeTask?.title}</DialogTitle>
          {activeTask ? (
            <TaskDetailSheet
              task={activeTask}
              canApprove={viewer.canPerm("tasks.approve") || viewer.canPerm("tasks.reject") || viewer.canPerm("tasks.manage")}
              canAssign={canAssign}
              employees={empsQ.data ?? []}
              onUpdated={(updated) => {
                setActiveTask(updated);
                refresh();
              }}
            />
          ) : null}
        </SheetContent>
      </Sheet>
    </AdminPage>
  );
}

function TaskCard({ task: t, onClick }: { task: TaskDto; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-xl border border-border bg-card p-3.5 text-left shadow-sm transition-all hover:border-primary/40 hover:shadow-card"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-display text-[14.5px] font-semibold text-foreground">{t.title}</p>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${PRIORITY_STYLE[t.priority]}`}>{t.priority}</span>
      </div>
      {t.description ? <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{t.description}</p> : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
        <span>{t.assignees.length ? t.assignees.map((a) => a.displayName).join(", ") : "Unassigned"}</span>
        <span className="inline-flex items-center gap-2">
          {t.dueAt ? <span>Due {shortDate(t.dueAt)}</span> : null}
          <span className="inline-flex items-center gap-0.5"><MessageSquare className="size-3" /> {t.commentCount}</span>
        </span>
      </div>
    </button>
  );
}

function TaskDetailSheet({
  task, canApprove, canAssign, employees, onUpdated,
}: {
  task: TaskDto;
  canApprove: boolean;
  canAssign: boolean;
  employees: { userId: string; user: { displayName: string } }[];
  onUpdated: (t: TaskDto) => void;
}) {
  const qc = useQueryClient();
  const [comment, setComment] = useState("");
  const [reviewNote, setReviewNote] = useState(task.reviewNote ?? "");
  const [assigneeIds, setAssigneeIds] = useState<string[]>(task.assignees.map((a) => a.id));
  const [busy, setBusy] = useState(false);

  const commentsQ = useQuery({ queryKey: ["admin", "task-comments", task.id], queryFn: () => api().admin.taskComments(task.id) });

  const patchTask = async (patch: Parameters<ReturnType<typeof api>["admin"]["updateTask"]>[1]) => {
    setBusy(true);
    try {
      const updated = await api().admin.updateTask(task.id, patch);
      toast.success({ title: "Task updated" });
      onUpdated(updated);
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const postComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) return;
    setBusy(true);
    try {
      await api().admin.addTaskComment(task.id, comment.trim());
      setComment("");
      void qc.invalidateQueries({ queryKey: ["admin", "task-comments", task.id] });
      onUpdated({ ...task, commentCount: task.commentCount + 1 });
    } catch (err) {
      toast.error({ title: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 space-y-5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLE[task.status]}`}>{task.status}</span>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${PRIORITY_STYLE[task.priority]}`}>{task.priority}</span>
        {task.departmentName ? <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs">{task.departmentName}</span> : null}
      </div>

      {task.description ? <p className="whitespace-pre-wrap text-muted-foreground">{task.description}</p> : null}

      <div className="flex flex-wrap gap-2">
        {task.status !== "IN_PROGRESS" && task.status !== "COMPLETED" ? (
          <Button size="sm" variant="outline" loading={busy} onClick={() => void patchTask({ status: "IN_PROGRESS" })}>
            Start Work
          </Button>
        ) : null}
        {task.status !== "UNDER_REVIEW" && task.status !== "COMPLETED" ? (
          <Button size="sm" variant="outline" loading={busy} onClick={() => void patchTask({ status: "UNDER_REVIEW" })}>
            Submit for Review
          </Button>
        ) : null}
        {canApprove && task.status !== "COMPLETED" ? (
          <>
            <Button size="sm" loading={busy} onClick={() => void patchTask({ status: "COMPLETED", reviewNote: reviewNote || null })}>
              <CheckCircle2 /> Approve
            </Button>
            <Button size="sm" variant="danger" loading={busy} onClick={() => void patchTask({ status: "REJECTED", reviewNote: reviewNote || "Changes requested" })}>
              <XCircle /> Reject
            </Button>
          </>
        ) : null}
      </div>

      {canApprove ? (
        <div>
          <label className="text-xs font-semibold text-muted-foreground">Review note</label>
          <Input value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Optional review feedback..." className="mt-1" />
        </div>
      ) : null}

      {canAssign && employees.length ? (
        <div className="border-t border-border pt-4 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">Reassign employees</p>
          <div className="flex flex-wrap gap-1.5">
            {employees.map((e) => {
              const on = assigneeIds.includes(e.userId);
              return (
                <button
                  key={e.userId}
                  type="button"
                  onClick={() => setAssigneeIds((prev) => (on ? prev.filter((x) => x !== e.userId) : [...prev, e.userId]))}
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${on ? "border-primary bg-primary text-white" : "border-border bg-ground-2"}`}
                >
                  {e.user.displayName}
                </button>
              );
            })}
          </div>
          <Button size="sm" variant="outline" loading={busy} onClick={() => void patchTask({ assigneeIds })}>
            Save assignees
          </Button>
        </div>
      ) : null}

      <div className="border-t border-border pt-4 space-y-3">
        <h4 className="font-display font-bold">Internal Comments</h4>
        <div className="space-y-2 max-h-56 overflow-y-auto">
          {!commentsQ.data?.length ? (
            <p className="text-xs text-muted-foreground">No comments yet.</p>
          ) : (
            commentsQ.data.map((c) => (
              <div key={c.id} className="rounded-lg border border-border bg-ground-2/60 p-2.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">{c.author.displayName}</span>
                  <span className="text-muted-foreground">{shortDate(c.createdAt)}</span>
                </div>
                <p className="mt-1 text-[13px]">{c.body}</p>
              </div>
            ))
          )}
        </div>
        <form onSubmit={(e) => void postComment(e)} className="flex gap-2">
          <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment..." />
          <Button type="submit" size="sm" loading={busy}>Send</Button>
        </form>
      </div>
    </div>
  );
}

function CreateTaskDialog({
  open, onClose, employees, departments, canAssign, onCreated,
}: {
  open: boolean;
  onClose: () => void;
  employees: { userId: string; user: { displayName: string } }[];
  departments: { id: string; name: string }[];
  canAssign: boolean;
  onCreated: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [departmentId, setDepartmentId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [teamVisible, setTeamVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api().admin.createTask({
        title,
        description: description || null,
        priority,
        departmentId: departmentId || null,
        dueAt: dueDate ? new Date(`${dueDate}T23:59:59Z`).toISOString() : null,
        assigneeIds: canAssign ? assigneeIds : undefined,
        teamVisible,
      });
      toast.success({ title: "Task created" });
      setTitle("");
      setDescription("");
      setAssigneeIds([]);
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
        <DialogTitle className="font-display text-lg font-bold">Create task</DialogTitle>
        <form onSubmit={(e) => void submit(e)} className="mt-4 space-y-3">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Task title" required />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Task instructions and deliverables..."
            rows={3}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              value={priority}
              onValueChange={(v) => setPriority(v as TaskPriority)}
              options={TASK_PRIORITIES.map((p) => ({ value: p, label: p }))}
              aria-label="Priority"
            />
            <Select
              value={departmentId || "none"}
              onValueChange={(v) => setDepartmentId(v === "none" ? "" : v)}
              options={[{ value: "none", label: "No department" }, ...departments.map((d) => ({ value: d.id, label: d.name }))]}
              aria-label="Department"
            />
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} aria-label="Deadline" />
          </div>
          {canAssign && employees.length ? (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Assign to employees</p>
              <div className="flex flex-wrap gap-1.5">
                {employees.map((e) => {
                  const on = assigneeIds.includes(e.userId);
                  return (
                    <button
                      key={e.userId}
                      type="button"
                      onClick={() => setAssigneeIds((prev) => (on ? prev.filter((x) => x !== e.userId) : [...prev, e.userId]))}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${on ? "border-primary bg-primary text-white" : "border-border bg-ground-2"}`}
                    >
                      {e.user.displayName}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={teamVisible} onChange={(e) => setTeamVisible(e.target.checked)} />
            Share visibility with all employees in the selected department
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy}>Create task</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
