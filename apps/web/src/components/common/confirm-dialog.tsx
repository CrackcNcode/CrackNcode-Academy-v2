"use client";

import { useState, type ReactNode } from "react";
import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@open-lms/ui";
import { pick, useLocale } from "@/lib/i18n";

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive,
  onConfirm,
  children,
  testId = "confirm-dialog",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  /** The dismiss button, when "Cancel" would be ambiguous (cancelling a plan). */
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<unknown> | void;
  children?: ReactNode;
  testId?: string;
}) {
  const [busy, setBusy] = useState(false);
  const { locale } = useLocale();
  const resolvedConfirm = confirmLabel ?? pick(locale, "নিশ্চিত করুন", "Confirm");
  const resolvedCancel = cancelLabel ?? pick(locale, "বাতিল", "Cancel");
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent size="sm" data-testid={testId}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {children ? <DialogBody>{children}</DialogBody> : null}
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            {resolvedCancel}
          </Button>
          <Button
            variant={destructive ? "danger" : "primary"}
            loading={busy}
            data-testid="confirm-action"
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                onOpenChange(false);
              } catch {
                /* the mutation's own error toast covers it */
              } finally {
                setBusy(false);
              }
            }}
          >
            {resolvedConfirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
