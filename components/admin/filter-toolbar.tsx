"use client";

import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { activityTypes } from "@/tracks/validation";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  adminControlClass,
  formatAdminField,
  type AdminModelConfig,
  type AdminQueryParams,
} from "./shared";

export function AdminFilterToolbar({
  model,
  registry,
  pathname,
  query,
}: {
  model: string;
  registry: AdminModelConfig;
  pathname: string;
  query: AdminQueryParams;
}) {
  const t = useTranslations("Admin");
  const router = useRouter();

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const params = new URLSearchParams();
        for (const [k, v] of data) {
          if (v) params.set(k, String(v));
        }
        router.push(pathname + "?" + params);
      }}
    >
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">
        {t("search")}
        <input
          className={adminControlClass}
          name="q"
          maxLength={200}
          defaultValue={query.get("q") ?? ""}
        />
      </label>
      {registry.filters.map((f) => (
        <label
          key={f}
          className="grid gap-1 text-xs font-medium text-muted-foreground"
        >
          {formatAdminField(t, f)}
          {model === "users" &&
          ["active", "admin", "email_confirmed"].includes(f) ? (
            <select
              className={adminControlClass}
              name={f}
              defaultValue={query.get(f) ?? ""}
            >
              <option value="" />
              <option value="true">{t("yes")}</option>
              <option value="false">{t("no")}</option>
            </select>
          ) : model === "tracks" &&
            ["activity", "difficulty", "visibility"].includes(f) ? (
            <select
              className={adminControlClass}
              name={f}
              defaultValue={query.get(f) ?? ""}
            >
              <option value="" />
              {(f === "activity"
                ? activityTypes
                : f === "difficulty"
                  ? ["1", "2", "3", "4", "5"]
                  : ["public", "private"]
              ).map((option) => (
                <option key={option} value={option}>
                  {f === "difficulty" ? option : t(`options.${option}`)}
                </option>
              ))}
            </select>
          ) : model === "account_action_tokens" && f === "purpose" ? (
            <select
              className={adminControlClass}
              name={f}
              defaultValue={query.get(f) ?? ""}
            >
              <option value="" />
              {["email-confirmation", "password-reset"].map((purpose) => (
                <option key={purpose} value={purpose}>
                  {t(`options.${purpose}`)}
                </option>
              ))}
            </select>
          ) : (
            <input
              className={adminControlClass}
              name={f}
              defaultValue={query.get(f) ?? ""}
            />
          )}
        </label>
      ))}
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">
        {t("sort")}
        <select
          className={adminControlClass}
          name="sort"
          defaultValue={query.get("sort") ?? "created_at"}
        >
          {registry.fields.map((f) => (
            <option key={f} value={f}>
              {formatAdminField(t, f)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">
        {t("direction")}
        <select
          name="direction"
          className={adminControlClass}
          defaultValue={query.get("direction") ?? "desc"}
        >
          <option value="desc">{t("descending")}</option>
          <option value="asc">{t("ascending")}</option>
        </select>
      </label>
      <input
        type="hidden"
        name="pageSize"
        value={query.get("pageSize") ?? "25"}
      />
      <Button type="submit" className="min-h-11">
        {t("apply")}
      </Button>
      <Link
        href={pathname}
        prefetch={false}
        className={buttonVariants({
          variant: "outline",
          className: "min-h-11",
        })}
      >
        {t("reset")}
      </Link>
    </form>
  );
}
