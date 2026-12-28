import {
  adminEditableFields,
  adminModels,
  type AdminModel,
} from "@/admin/models";
import type {
  AdminFieldErrors,
  AdminMutationRequest,
  AdminOverviewDay,
  AdminPage,
  AdminRecord,
  AdminValue,
} from "@/admin/types";

export type AdminOverviewCard = {
  model: string;
  filters: Record<string, string>;
  count: number;
};

export type AdminOverviewStorage = {
  files: number;
  bytes: string;
};

export type AdminSnapshot = Partial<AdminPage> & {
  history?: AdminOverviewDay[];
  record?: AdminRecord;
  data?: unknown[];
  cards?: AdminOverviewCard[];
  storage?: AdminOverviewStorage;
};

export type AdminModelConfig = (typeof adminModels)[AdminModel];

export type AdminTranslator = {
  (key: string): string;
  has(key: string): boolean;
};

export type AdminQueryParams = Pick<URLSearchParams, "get" | "toString">;

export type ParsedAdminRoute = {
  model?: string;
  id?: string;
  valid: boolean;
  registry?: AdminModelConfig;
};

export const adminTableColumns: Readonly<Record<string, readonly string[]>> = {
  track_comments: ["text", "track_id", "author_id", "created_at"],
  track_comment_replies: ["text", "comment_id", "author_id", "created_at"],
  users: [
    "first_name",
    "last_name",
    "email",
    "active",
    "admin",
    "email_confirmed",
    "created_at",
  ],
  tracks: [
    "name",
    "owner_id",
    "activity",
    "visibility",
    "distance_meters",
    "created_at",
  ],
  stored_files: [
    "id",
    "owner_id",
    "purpose",
    "status",
    "byte_size",
    "created_at",
  ],
  track_lists: ["name", "owner_id", "membership_count", "created_at"],
  track_list_memberships: ["list_id", "track_id", "created_at"],
  sessions: ["user_id", "expires_at", "created_at"],
  account_action_tokens: [
    "user_id",
    "purpose",
    "expires_at",
    "consumed_at",
    "revoked_at",
  ],
};

export const adminControlClass =
  "min-h-11 rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] duration-200 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40";

const optionFields = new Set([
  "activity",
  "visibility",
  "status",
  "state",
  "purpose",
]);

const storageUnits = [
  "byte",
  "kilobyte",
  "megabyte",
  "gigabyte",
  "terabyte",
  "petabyte",
] as const;

export function parseAdminRoute(pathname: string): ParsedAdminRoute {
  const parts = pathname.split("/").filter(Boolean);
  const model = parts[1];
  const id = parts[2] ? decodeURIComponent(parts[2]) : undefined;
  const valid = !!model && Object.hasOwn(adminModels, model);
  const registry = valid ? adminModels[model as AdminModel] : undefined;
  return { model, id, valid, registry };
}

export function buildAdminEndpoint(
  model: string | undefined,
  id: string | undefined,
  query: AdminQueryParams,
): string {
  const endpoint = model
    ? `/api/admin/${encodeURIComponent(model)}${id ? "/" + encodeURIComponent(id) : ""}`
    : "/api/admin/overview";
  const params = id
    ? new URLSearchParams({
        page: query.get("page") ?? "1",
        pageSize: query.get("pageSize") ?? "25",
      })
    : new URLSearchParams(query.toString());
  return endpoint + "?" + params;
}

export function buildAdminHref(
  pathname: string,
  query: AdminQueryParams,
  changes: Record<string, string>,
): string {
  const next = new URLSearchParams(query.toString());
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return pathname + "?" + next;
}

export function buildAdminListHref(model: string, back: string): string {
  return "/admin/" + model + (back ? "?" + back : "");
}

export function buildAdminDetailHref(
  pathname: string,
  id: string,
  query: AdminQueryParams,
): string {
  return (
    pathname +
    "/" +
    encodeURIComponent(id) +
    "?" +
    new URLSearchParams({ back: query.toString() })
  );
}

export function buildAdminRelatedHref(model: string, id: string): string {
  return "/admin/" + model + "/" + encodeURIComponent(id);
}

export function formatAdminMessage(t: AdminTranslator, code: string): string {
  return t.has("errors." + code)
    ? t("errors." + code)
    : t("errors.unavailable");
}

export function formatAdminValidationError(
  t: AdminTranslator,
  code: string,
): string {
  return t.has("validation." + code)
    ? t("validation." + code)
    : t("validation.invalid");
}

export function omitAdminFieldError(
  errors: AdminFieldErrors,
  field: string,
): AdminFieldErrors {
  if (!errors[field]) return errors;
  const next = { ...errors };
  delete next[field];
  return next;
}

export function formatAdminField(t: AdminTranslator, name: string): string {
  return t.has("fields." + name)
    ? t("fields." + name)
    : name.replaceAll("_", " ");
}

export function formatAdminModelName(t: AdminTranslator, name: string): string {
  return t.has("models." + name) ? t("models." + name) : name;
}

export function formatAdminValue(
  t: AdminTranslator,
  value: AdminValue | undefined,
  fieldName?: string,
): string {
  if (value == null) return "—";
  if (typeof value === "boolean") return t(value ? "yes" : "no");
  if (typeof value === "object") return JSON.stringify(value);
  if (
    typeof value === "string" &&
    fieldName &&
    optionFields.has(fieldName) &&
    t.has("options." + value)
  ) {
    return t("options." + value);
  }
  return String(value);
}

export function formatAdminRowLabel(record: AdminRecord): string {
  return String(
    record.values.name ||
      record.values.email ||
      record.values.text ||
      record.values.id ||
      record.id,
  );
}

export function formatAdminStorageSize(
  bytes: number | string | undefined,
  locale: string,
): string {
  const storageBytes = Number(bytes ?? 0);
  const unitIndex =
    storageBytes > 0
      ? Math.min(
          Math.floor(Math.log10(storageBytes) / 3),
          storageUnits.length - 1,
        )
      : 0;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: storageUnits[unitIndex],
    unitDisplay: "narrow",
    maximumFractionDigits: 1,
  }).format(storageBytes / 1000 ** unitIndex);
}

export function getAdminOverviewCardKey(card: AdminOverviewCard): string {
  return (
    "stats." +
    (card.model === "users"
      ? card.filters.active
        ? "activeUsers"
        : "totalUsers"
      : card.filters.visibility
        ? "publicTracks"
        : "totalTracks")
  );
}

export function getAdminConfirmConsequenceKey(
  confirm: AdminMutationRequest,
): string {
  if (confirm.operation === "update") {
    return ["track_comments", "track_comment_replies"].includes(confirm.model)
      ? "discussionUpdateConsequences"
      : "updateConsequences";
  }
  if (confirm.operation === "revoke") return "revokeConsequences";
  if (confirm.model === "track_comments") return "commentDeleteConsequences";
  if (confirm.model === "track_comment_replies") {
    return "replyDeleteConsequences";
  }
  return "deleteConsequences";
}

export function getAdminModelColumns(
  model: string,
  fields: readonly string[],
): readonly string[] {
  return adminTableColumns[model] ?? fields;
}

export function parseAdminEditFormValues(
  model: string,
  data: FormData,
): Record<string, AdminValue> {
  const values: Record<string, AdminValue> = {};
  for (const field of adminEditableFields[model] ?? []) {
    const raw = String(data.get(field) ?? "");
    values[field] = ["active", "admin"].includes(field)
      ? raw === "true"
        ? true
        : raw === "false"
          ? false
          : raw
      : field === "difficulty"
        ? raw.trim() === ""
          ? null
          : Number(raw)
        : field === "tags"
          ? raw
              .split("\n")
              .map((item) => item.trim())
              .filter(Boolean)
          : field === "display_name"
            ? raw || null
            : raw;
  }
  return values;
}
