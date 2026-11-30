"use client";

import { useMemo, useState } from "react";
import { Package, Plus, Trash2 } from "lucide-react";
import { Button, IconButton, toast } from "@open-lms/ui";
import { useQueryClient } from "@tanstack/react-query";
import type { AdminBundle, AdminPlan } from "@open-lms/types";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { usePagedList } from "@/lib/hooks/queries";
import { formatMoney } from "@/lib/money";
import { qk } from "@/lib/query-keys";
import { CourseCover } from "@/components/course/course-cover";
import { AdminPage, DataTable, FilterBar, pagedTable, useUrlState, type Column } from "../shell";
import { BundleSheet } from "./bundle-sheet";
import { CatalogStatusBadge, usePlansList } from "./commerce-bits";
import { planPriceSummary } from "./commerce-model";
import { PlanSheet } from "./plan-sheet";

type View = "plans" | "bundles";
const VIEWS: { value: View; label: string }[] = [
  { value: "plans", label: "Plans" },
  { value: "bundles", label: "Bundles" },
];

const n = (v: number) => new Intl.NumberFormat().format(v);

export function AdminPlans() {
  const url = useUrlState();
  const view: View = url.get("view") === "bundles" ? "bundles" : "plans";
  const open = url.get("open") || null;

  return (
    <AdminPage
      title="Plans and bundles"
      description={view === "plans" ? "Subscription plans: what they include and what they cost each month or year." : "Groups of courses sold together for one price."}
      actions={
        <Button onClick={() => url.set({ open: "new" })} data-testid={view === "plans" ? "plan-new" : "bundle-new"}>
          <Plus /> {view === "plans" ? "New plan" : "New bundle"}
        </Button>
      }
      testId="admin-plans"
    >
      {view === "plans" ? <PlansTable open={open} onTab={(v) => url.set({ view: v === "plans" ? null : v, open: null, q: null })} /> : <BundlesTable open={open} onTab={(v) => url.set({ view: v === "plans" ? null : v, open: null, q: null })} />}
    </AdminPage>
  );
}

function PlansTable({ open, onTab }: { open: string | null; onTab: (v: View) => void }) {
  const url = useUrlState();
  const qc = useQueryClient();
  const q = usePlansList();
  const [deleteTarget, setDeleteTarget] = useState<AdminPlan | null>(null);
  const rows = useMemo(() => [...(q.data ?? [])].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)), [q.data]);
  const columns = useMemo<Column<AdminPlan>[]>(
    () => [
      {
        key: "name",
        header: "Plan",
        sortValue: (r) => r.name,
        cell: (r) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">{r.name}</p>
            <p className="truncate text-[12.5px] text-muted-foreground">/{r.slug}</p>
          </div>
        ),
      },
      { key: "status", header: "Status", cell: (r) => <CatalogStatusBadge status={r.status} /> },
      { key: "prices", header: "Prices", hideBelow: "md", cell: (r) => planPriceSummary(r.prices) || <span className="text-subtle-foreground">No prices</span> },
      { key: "trial", header: "Trial", hideBelow: "lg", cell: (r) => (r.trialDays ? `${r.trialDays} days` : <span className="text-subtle-foreground">None</span>) },
      { key: "subs", header: "Active subscribers", align: "right", sortValue: (r) => r.activeSubscribers, cell: (r) => n(r.activeSubscribers) },
      { key: "position", header: "Order", align: "right", hideBelow: "lg", sortValue: (r) => r.position, cell: (r) => r.position },
      {
        key: "actions",
        header: "",
        align: "right",
        cell: (r) => (
          <IconButton
            type="button"
            variant="ghost"
            size="sm"
            label={`Delete ${r.name}`}
            className="text-muted-foreground hover:text-danger"
            onClick={(e) => {
              e.stopPropagation();
              setDeleteTarget(r);
            }}
            data-testid={`plan-delete-${r.slug}`}
          >
            <Trash2 />
          </IconButton>
        ),
      },
    ],
    [],
  );
  const plan = open && open !== "new" ? rows.find((p) => p.id === open) ?? null : null;

  return (
    <>
      <FilterBar className="mb-4" tabs={VIEWS} tab="plans" onTabChange={onTab} tabsLabel="Plans or bundles" testId="plans-view" />
      <DataTable
        caption="Plans"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={q.isPending}
        error={q.error}
        onRetry={() => void q.refetch()}
        onRowClick={(r) => url.set({ open: r.id })}
        selectedKey={open}
        rowTestId={(r) => `plan-row-${r.slug}`}
        empty={{ icon: <Package />, title: "No plans yet", description: "A plan gives subscribers every course marked as included in subscriptions.", action: <Button variant="outline" onClick={() => url.set({ open: "new" })}>Create a plan</Button> }}
        testId="plans-table"
      />
      <PlanSheet open={open === "new" || !!plan} plan={plan} onClose={() => url.set({ open: null })} onCreated={(p) => url.set({ open: p.id })} />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={deleteTarget ? `Delete "${deleteTarget.name}"?` : "Delete plan?"}
        description={
          deleteTarget && deleteTarget.activeSubscribers > 0
            ? `This plan has ${deleteTarget.activeSubscribers} active subscriber(s). Plans with subscriptions or order history cannot be deleted — archive it instead.`
            : "This permanently removes the plan, its prices, and any coupon targets. Plans with existing subscriptions or order history cannot be deleted."
        }
        confirmLabel="Delete plan"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await api().adminCommerce.deletePlan(deleteTarget.id);
            qc.setQueryData<AdminPlan[]>(qk.admin.list("plans"), (old) => (old ? old.filter((p) => p.id !== deleteTarget.id) : old));
            void qc.invalidateQueries({ queryKey: qk.admin.list("plans") });
            void qc.invalidateQueries({ queryKey: ["plans"] });
            if (open === deleteTarget.id) url.set({ open: null });
            toast.success({ title: `Deleted "${deleteTarget.name}".` });
          } catch (err) {
            toast.error({ title: errorMessage(err) });
            throw err;
          }
        }}
        testId="plan-row-delete-confirm"
      />
    </>
  );
}

function BundlesTable({ open, onTab }: { open: string | null; onTab: (v: View) => void }) {
  const url = useUrlState();
  const qc = useQueryClient();
  const q = url.get("q");
  const [deleteTarget, setDeleteTarget] = useState<AdminBundle | null>(null);
  const list = usePagedList<AdminBundle>({
    queryKey: qk.admin.list("bundles", { q }),
    fetchPage: (cursor) => api().adminCommerce.bundles({ q: q || undefined, cursor, limit: 30 }),
  });
  const columns = useMemo<Column<AdminBundle>[]>(
    () => [
      {
        key: "title",
        header: "Bundle",
        cell: (r) => (
          <div className="flex min-w-0 items-center gap-3">
            <div className="w-16 shrink-0 overflow-hidden rounded-md">
              <CourseCover src={r.cover?.thumbUrl ?? r.cover?.url ?? null} title={r.title} seed={r.slug} size="sm" rounded="none" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{r.title}</p>
              <p className="truncate text-[12.5px] text-muted-foreground">/{r.slug}</p>
            </div>
          </div>
        ),
        className: "min-w-[240px]",
      },
      { key: "status", header: "Status", cell: (r) => <CatalogStatusBadge status={r.status} /> },
      { key: "courses", header: "Courses", align: "right", cell: (r) => r.courseIds.length },
      {
        key: "prices",
        header: "Prices",
        align: "right",
        hideBelow: "md",
        cell: (r) => {
          const ps = r.prices.filter((p) => p.active && !p.interval);
          return ps.length ? ps.map((p) => formatMoney(p.amount, { compact: true })).join(" · ") : <span className="text-subtle-foreground">No prices</span>;
        },
      },
      {
        key: "actions",
        header: "",
        align: "right",
        cell: (r) => (
          <IconButton
            type="button"
            variant="ghost"
            size="sm"
            label={`Delete ${r.title}`}
            className="text-muted-foreground hover:text-danger"
            onClick={(e) => {
              e.stopPropagation();
              setDeleteTarget(r);
            }}
            data-testid={`bundle-delete-${r.slug}`}
          >
            <Trash2 />
          </IconButton>
        ),
      },
    ],
    [],
  );

  return (
    <>
      <FilterBar
        className="mb-4"
        tabs={VIEWS}
        tab="bundles"
        onTabChange={onTab}
        tabsLabel="Plans or bundles"
        search={q}
        onSearchChange={(v) => url.set({ q: v })}
        searchPlaceholder="Search bundles"
        testId="bundles-view"
      />
      <DataTable
        caption="Bundles"
        columns={columns}
        rowKey={(r) => r.id}
        onRowClick={(r) => url.set({ open: r.id })}
        selectedKey={open}
        rowTestId={(r) => `bundle-row-${r.slug}`}
        empty={{ icon: <Package />, title: q ? "No bundles match" : "No bundles yet", description: q ? "Try another title." : "Sell several courses together, usually for less than buying them one by one." }}
        testId="bundles-table"
        {...pagedTable(list)}
      />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={deleteTarget ? `Delete "${deleteTarget.title}"?` : "Delete bundle?"}
        description="This permanently removes the bundle, its course associations, prices, and coupon targets. Bundles with existing purchase history cannot be deleted and should be archived instead."
        confirmLabel="Delete bundle"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await api().adminCommerce.deleteBundle(deleteTarget.id);
            qc.removeQueries({ queryKey: qk.admin.detail("bundles", deleteTarget.id) });
            void qc.invalidateQueries({ queryKey: qk.admin.list("bundles") });
            void qc.invalidateQueries({ queryKey: qk.bundles });
            if (open === deleteTarget.id) url.set({ open: null });
            toast.success({ title: `Deleted "${deleteTarget.title}".` });
          } catch (err) {
            toast.error({ title: errorMessage(err) });
            throw err;
          }
        }}
        testId="bundle-row-delete-confirm"
      />
      <BundleSheet id={open} onClose={() => url.set({ open: null })} onCreated={(b) => url.set({ open: b.id })} />
    </>
  );
}
