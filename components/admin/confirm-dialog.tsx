"use client";

import { type ComponentProps, useRef } from "react";
import { useTranslations } from "next-intl";
import type { AdminMutationRequest } from "@/admin/types";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatAdminField,
  formatAdminMessage,
  formatAdminRowLabel,
  formatAdminValue,
  getAdminConfirmConsequenceKey,
  type AdminSnapshot,
} from "./shared";

export function AdminConfirmDialog({
  confirm,
  snapshot,
  pending,
  error,
  finalFocus,
  onClose,
  onConfirm,
}: {
  confirm: AdminMutationRequest;
  snapshot: AdminSnapshot | null;
  pending: boolean;
  error: string;
  finalFocus?: ComponentProps<typeof DialogContent>["finalFocus"];
  onClose(): void;
  onConfirm(): void;
}) {
  const t = useTranslations("Admin");
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open
      disablePointerDismissal={pending}
      onOpenChange={(open, details) => {
        if (open) return;
        if (pending) details.cancel();
        else onClose();
      }}
    >
      <DialogContent
        aria-labelledby="admin-confirm-title"
        aria-describedby="admin-confirm-description"
        aria-busy={pending}
        initialFocus={cancelRef}
        finalFocus={finalFocus}
        closeButtonProps={{ disabled: pending }}
      >
        <DialogHeader>
          <DialogTitle
            id="admin-confirm-title"
            className="pr-10 text-xl font-semibold tracking-tight text-balance"
          >
            {t("confirm")}
          </DialogTitle>
          <DialogDescription
            id="admin-confirm-description"
            className="max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground"
          >
            {t(getAdminConfirmConsequenceKey(confirm))}
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-48 space-y-1.5 overflow-auto rounded-lg border border-border/60 bg-muted/40 p-3 text-sm">
          {confirm.ids.map((targetId) => (
            <li key={targetId} className="break-all">
              {formatAdminRowLabel(
                snapshot?.rows?.find((row) => row.id === targetId) ??
                  snapshot?.record ?? {
                    id: targetId,
                    values: {},
                    related: [],
                    selectable: false,
                  },
              )}
            </li>
          ))}
        </ul>
        {confirm.values && (
          <dl className="max-h-48 divide-y divide-border/60 overflow-auto rounded-lg border border-border/60 bg-muted/40 px-3 text-sm tabular-nums">
            {Object.entries(confirm.values).map(([field, rawValue]) => (
              <div
                key={field}
                className="grid gap-1 py-2 sm:grid-cols-[120px_minmax(0,1fr)]"
              >
                <dt className="text-muted-foreground">
                  {formatAdminField(t, field)}
                </dt>
                <dd className="break-all font-medium">
                  {formatAdminValue(t, rawValue, field)}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {error && (
          <Alert role="alert" variant="destructive">
            {formatAdminMessage(t, error)}
          </Alert>
        )}
        <DialogFooter>
          <Button
            ref={cancelRef}
            variant="outline"
            className="min-h-11"
            disabled={pending}
            onClick={onClose}
          >
            {t("cancel")}
          </Button>
          <Button
            variant={confirm.operation === "update" ? "default" : "destructive"}
            className="min-h-11"
            disabled={pending}
            onClick={onConfirm}
          >
            {t(pending ? "saving" : "confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
