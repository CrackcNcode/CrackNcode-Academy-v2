"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Eye, ShieldCheck } from "lucide-react";
import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Field, Input, toast } from "@open-lms/ui";
import type { ImpersonationMode } from "@open-lms/types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";

export interface ImpersonateTarget {
  id: string;
  displayName: string;
  username: string;
  email: string;
  role?: string;
  status?: string;
}

export function ImpersonateDialog({
  target,
  onClose,
}: {
  target: ImpersonateTarget | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { acceptSession } = useAuth();
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<ImpersonationMode>("READ_ONLY");
  const [busy, setBusy] = useState(false);

  const start = async () => {
    if (!target) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      toast.error({ title: "Please enter a brief reason (at least 3 characters)" });
      return;
    }
    setBusy(true);
    try {
      const result = await api().admin.startImpersonation({
        targetUserId: target.id,
        reason: trimmed,
        mode,
      });
      acceptSession(result);
      setReason("");
      setMode("READ_ONLY");
      onClose();
      toast.success({ title: `Now viewing as ${target.displayName}` });
      router.push("/my-learning");
    } catch (e) {
      toast.error({ title: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!target} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg" data-testid="impersonate-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="size-5 text-primary" />
            View as User
          </DialogTitle>
          <DialogDescription>
            You are about to enter another user&apos;s experience using a secure, audited impersonation session.
          </DialogDescription>
        </DialogHeader>

        {target ? (
          <DialogBody className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/50 p-3.5 text-[13px]">
              <div className="grid grid-cols-[90px_1fr] gap-y-1.5">
                <span className="font-medium text-muted-foreground">Name</span>
                <span className="font-semibold text-foreground">{target.displayName}</span>
                <span className="font-medium text-muted-foreground">Email</span>
                <span className="text-foreground">{target.email}</span>
                <span className="font-medium text-muted-foreground">Account ID</span>
                <span className="font-mono text-[12px] text-muted-foreground">{target.id}</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning-soft p-3 text-[12.5px] text-warning-soft-foreground">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                Your Super Admin session remains safely preserved. Sensitive actions (payments, password/2FA changes, account deletion, and admin controls) are always blocked, and all activity is logged.
              </p>
            </div>

            <Field label="Reason for viewing as this user" htmlFor="impersonate-reason">
              <Input
                id="impersonate-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Investigating course progress or certificate issue (#142)"
                maxLength={500}
                data-testid="impersonate-reason-input"
              />
            </Field>

            <div className="space-y-2">
              <span className="block text-[13px] font-medium text-foreground">Session Mode</span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode("READ_ONLY")}
                  className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                    mode === "READ_ONLY"
                      ? "border-primary bg-primary/5 text-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                    <ShieldCheck className="size-4 text-primary" />
                    Read-Only (Recommended)
                  </span>
                  <span className="mt-1 text-[11.5px] text-muted-foreground">
                    Inspect dashboard, courses, and progress without modifying data.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("INTERACTIVE")}
                  className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                    mode === "INTERACTIVE"
                      ? "border-warning bg-warning-soft text-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                    <AlertTriangle className="size-4 text-warning" />
                    Interactive Test Mode
                  </span>
                  <span className="mt-1 text-[11.5px] text-muted-foreground">
                    Allows non-sensitive student actions; every action is audited.
                  </span>
                </button>
              </div>
            </div>
          </DialogBody>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void start()} loading={busy} data-testid="confirm-impersonate-btn">
            <Eye className="mr-1.5 size-4" />
            Start View as User
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
