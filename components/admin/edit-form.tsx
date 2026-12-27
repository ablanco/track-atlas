"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { validateAdminEditValues } from "@/admin/edit-validation";
import { adminEditableFields } from "@/admin/models";
import type { AdminFieldErrors, AdminRecord, AdminValue } from "@/admin/types";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { activityTypes } from "@/tracks/validation";
import {
  adminControlClass,
  formatAdminField,
  formatAdminValidationError,
  parseAdminEditFormValues,
} from "./shared";

const requiredFields = new Set([
  "text",
  "first_name",
  "last_name",
  "date_of_birth",
  "email",
  "name",
  "description",
  "difficulty",
]);

export function AdminEditForm({
  model,
  record,
  serverErrors,
  serverErrorCount = 0,
  onClearServerError,
  onClearServerErrors,
  onSave,
}: {
  model: string;
  record: AdminRecord;
  serverErrors?: AdminFieldErrors;
  serverErrorCount?: number;
  onClearServerError?(field: string): void;
  onClearServerErrors?(): void;
  onSave(values: Record<string, AdminValue>): void;
}) {
  const t = useTranslations("Admin");
  const formId = useId();
  const alertRef = useRef<HTMLDivElement>(null);
  const [localErrors, setLocalErrors] = useState<AdminFieldErrors>({});
  const [submitErrorCount, setSubmitErrorCount] = useState(0);
  const fields = adminEditableFields[model] ?? [];
  const tags = Array.isArray(record.values.tags)
    ? record.values.tags.map(String)
    : [];

  const fieldErrors: AdminFieldErrors = { ...serverErrors, ...localErrors };
  const hasErrors = Object.keys(fieldErrors).length > 0;

  useEffect(() => {
    if (hasErrors && (submitErrorCount > 0 || serverErrorCount > 0)) {
      alertRef.current?.focus();
    }
  }, [hasErrors, submitErrorCount, serverErrorCount]);

  function clearFieldError(field: string) {
    if (localErrors[field]) {
      setLocalErrors((current) => {
        if (!current[field]) return current;
        const next = { ...current };
        delete next[field];
        return next;
      });
    }
    if (serverErrors?.[field]) {
      onClearServerError?.(field);
    }
  }

  return (
    <form
      noValidate
      className="space-y-4 rounded-xl border border-border/60 bg-card p-5 shadow-xs"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const values = parseAdminEditFormValues(model, data);
        const validation = validateAdminEditValues(model, values);
        if (!validation.ok) {
          onClearServerErrors?.();
          setLocalErrors(validation.fieldErrors);
          setSubmitErrorCount((count) => count + 1);
          return;
        }
        setLocalErrors({});
        onClearServerErrors?.();
        onSave(values);
      }}
    >
      <h2 className="text-lg font-semibold tracking-tight">{t("edit")}</h2>
      {hasErrors && (
        <Alert ref={alertRef} role="alert" tabIndex={-1} variant="destructive">
          {t("validation.summary")}
        </Alert>
      )}
      {fields.map((field) => {
        const fieldId = `${formId}-${field}`;
        const errorCode = fieldErrors[field];
        const errorId = `${fieldId}-error`;
        const ariaInvalid = errorCode ? true : undefined;
        const ariaDescribedBy = errorCode ? errorId : undefined;
        const isRequired = requiredFields.has(field);

        return (
          <Field key={field} className="gap-2">
            <FieldLabel htmlFor={fieldId}>
              {formatAdminField(t, field)}
            </FieldLabel>
            {["active", "admin"].includes(field) ? (
              <select
                id={fieldId}
                className={adminControlClass}
                name={field}
                defaultValue={String(record.values[field])}
                aria-invalid={ariaInvalid}
                aria-describedby={ariaDescribedBy}
                onChange={() => clearFieldError(field)}
              >
                <option value="true">{t("yes")}</option>
                <option value="false">{t("no")}</option>
              </select>
            ) : field === "activity" || field === "visibility" ? (
              <select
                id={fieldId}
                className={adminControlClass}
                name={field}
                defaultValue={String(record.values[field])}
                aria-invalid={ariaInvalid}
                aria-describedby={ariaDescribedBy}
                onChange={() => clearFieldError(field)}
              >
                {(field === "activity"
                  ? activityTypes
                  : ["private", "public"]
                ).map((option) => (
                  <option key={option} value={option}>
                    {t("options." + option)}
                  </option>
                ))}
              </select>
            ) : field === "text" ? (
              <textarea
                id={fieldId}
                className={adminControlClass}
                name={field}
                rows={6}
                required={isRequired}
                defaultValue={String(record.values[field] ?? "")}
                aria-invalid={ariaInvalid}
                aria-describedby={ariaDescribedBy}
                onChange={() => clearFieldError(field)}
              />
            ) : field === "tags" ? (
              <textarea
                key={tags.join("\n")}
                id={fieldId}
                className={adminControlClass}
                name={field}
                defaultValue={tags.join("\n")}
                placeholder={t("tagsHint")}
                aria-invalid={ariaInvalid}
                aria-describedby={ariaDescribedBy}
                onChange={() => clearFieldError(field)}
              />
            ) : (
              <input
                id={fieldId}
                className={adminControlClass}
                name={field}
                type={
                  field === "email"
                    ? "email"
                    : field === "date_of_birth"
                      ? "date"
                      : field === "difficulty"
                        ? "number"
                        : "text"
                }
                required={isRequired}
                min={field === "difficulty" ? 1 : undefined}
                max={field === "difficulty" ? 5 : undefined}
                defaultValue={String(record.values[field] ?? "").slice(
                  0,
                  field === "date_of_birth" ? 10 : undefined,
                )}
                aria-invalid={ariaInvalid}
                aria-describedby={ariaDescribedBy}
                onChange={() => clearFieldError(field)}
              />
            )}
            {errorCode && (
              <FieldError id={errorId}>
                {formatAdminValidationError(t, errorCode)}
              </FieldError>
            )}
          </Field>
        );
      })}
      <Button type="submit" className="min-h-11">
        {t("save")}
      </Button>
    </form>
  );
}
