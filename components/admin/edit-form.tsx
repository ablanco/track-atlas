"use client";

import { useTranslations } from "next-intl";
import { adminEditableFields } from "@/admin/models";
import type { AdminRecord, AdminValue } from "@/admin/types";
import { activityTypes } from "@/tracks/validation";
import { Button } from "@/components/ui/button";
import { adminControlClass, parseAdminEditFormValues } from "./shared";

export function AdminEditForm({
  model,
  record,
  onSave,
}: {
  model: string;
  record: AdminRecord;
  onSave(values: Record<string, AdminValue>): void;
}) {
  const t = useTranslations("Admin");
  const fields = adminEditableFields[model] ?? [];
  const tags = Array.isArray(record.values.tags)
    ? record.values.tags.map(String)
    : [];

  return (
    <form
      className="space-y-4 rounded-xl border border-border/60 bg-card p-5 shadow-xs"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        onSave(parseAdminEditFormValues(model, data));
      }}
    >
      <h2 className="text-lg font-semibold tracking-tight">{t("edit")}</h2>
      {fields.map((field) => (
        <label key={field} className="grid gap-2 text-sm font-medium">
          {t("fields." + field)}
          {["active", "admin"].includes(field) ? (
            <select
              className={adminControlClass}
              name={field}
              defaultValue={String(record.values[field])}
            >
              <option value="true">{t("yes")}</option>
              <option value="false">{t("no")}</option>
            </select>
          ) : field === "activity" || field === "visibility" ? (
            <select
              className={adminControlClass}
              name={field}
              defaultValue={String(record.values[field])}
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
              className={adminControlClass}
              name={field}
              rows={6}
              required
              defaultValue={String(record.values[field] ?? "")}
            />
          ) : field === "tags" ? (
            <textarea
              key={tags.join("\n")}
              className={adminControlClass}
              name={field}
              defaultValue={tags.join("\n")}
              placeholder={t("tagsHint")}
            />
          ) : (
            <input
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
              min={field === "difficulty" ? 1 : undefined}
              max={field === "difficulty" ? 5 : undefined}
              defaultValue={String(record.values[field] ?? "").slice(
                0,
                field === "date_of_birth" ? 10 : undefined,
              )}
            />
          )}
        </label>
      ))}
      <Button type="submit" className="min-h-11">
        {t("save")}
      </Button>
    </form>
  );
}
