import { adminEditableFields } from "./models";
import type {
  AdminFieldErrorCode,
  AdminFieldErrors,
  AdminValue,
} from "./types";
import { validateAccountInput } from "../auth/validation";
import { DISCUSSION_LIMITS } from "../tracks/comment-types";
import { listName, TrackListError } from "../tracks/list-validation";
import {
  TrackError,
  trimmedCodePointLength,
  validateTrackInput,
} from "../tracks/validation";

const PHOTO_CAPTION_LIMIT = 500;

const adminFieldErrorCodes = new Set<AdminFieldErrorCode>([
  "required",
  "tooLong",
  "invalid",
  "future",
  "duplicate",
]);

const userAccountFields = [
  ["first_name", "firstName"],
  ["last_name", "lastName"],
  ["display_name", "displayName"],
  ["date_of_birth", "dateOfBirth"],
  ["email", "email"],
] as const;

export type AdminEditValidationResult =
  | { ok: true; values: Record<string, AdminValue> }
  | { ok: false; fieldErrors: AdminFieldErrors };

function formatExistingDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? "");
}

function isAdminFieldErrorCode(value: unknown): value is AdminFieldErrorCode {
  return (
    typeof value === "string" &&
    adminFieldErrorCodes.has(value as AdminFieldErrorCode)
  );
}

function toAdminErrorCode(code: string | undefined): AdminFieldErrorCode {
  return isAdminFieldErrorCode(code) ? code : "invalid";
}

export function validateAdminEditValues(
  model: string,
  values: Record<string, unknown>,
  options: {
    existing?: Record<string, unknown>;
    today?: string;
  } = {},
): AdminEditValidationResult {
  if (!Object.hasOwn(adminEditableFields, model)) {
    return { ok: false, fieldErrors: {} };
  }

  if (model === "track_comments" || model === "track_comment_replies") {
    const raw = values.text;
    if (typeof raw !== "string") {
      return { ok: false, fieldErrors: { text: "invalid" } };
    }
    const text = raw.trim();
    if (!text.length) {
      return { ok: false, fieldErrors: { text: "required" } };
    }
    if (trimmedCodePointLength(text) > DISCUSSION_LIMITS.text) {
      return { ok: false, fieldErrors: { text: "tooLong" } };
    }
    if (raw.includes("\0") || !text.isWellFormed()) {
      return { ok: false, fieldErrors: { text: "invalid" } };
    }
    return { ok: true, values: { text } };
  }

  if (model === "track_photos") {
    const raw = values.caption;
    if (typeof raw !== "string") {
      return { ok: false, fieldErrors: { caption: "invalid" } };
    }
    if ([...raw].length > PHOTO_CAPTION_LIMIT) {
      return { ok: false, fieldErrors: { caption: "tooLong" } };
    }
    if (raw.includes("\0")) {
      return { ok: false, fieldErrors: { caption: "invalid" } };
    }
    return { ok: true, values: { caption: raw } };
  }

  if (model === "track_lists") {
    const raw = values.name;
    if (typeof raw !== "string" || raw.includes("\0")) {
      return { ok: false, fieldErrors: { name: "invalid" } };
    }
    try {
      const parsed = listName(values);
      return { ok: true, values: { name: parsed.name } };
    } catch (error) {
      if (error instanceof TrackListError) {
        const trimmed = raw.trim().normalize("NFC");
        if (!trimmed) return { ok: false, fieldErrors: { name: "required" } };
        if ([...trimmed].length > 100) {
          return { ok: false, fieldErrors: { name: "tooLong" } };
        }
      }
      return { ok: false, fieldErrors: { name: "invalid" } };
    }
  }

  if (model === "users") {
    const fieldErrors: AdminFieldErrors = {};
    const existing = options.existing ?? {};
    const today = options.today ?? new Date().toISOString().slice(0, 10);

    for (const key of ["active", "admin"] as const) {
      if (key in values && typeof values[key] !== "boolean") {
        fieldErrors[key] = "invalid";
      }
    }

    const form = new FormData();
    for (const [snake, camel] of userAccountFields) {
      const hasOverride = snake in values;
      const candidate = hasOverride ? values[snake] : existing[snake];
      if (hasOverride) {
        if (candidate !== null && typeof candidate !== "string") {
          fieldErrors[snake] = "invalid";
        } else if (typeof candidate === "string" && candidate.includes("\0")) {
          fieldErrors[snake] = "invalid";
        }
      }
      const stringValue =
        snake === "date_of_birth"
          ? formatExistingDate(candidate)
          : String(candidate ?? "");
      form.set(camel, stringValue);
    }
    form.set("password", "unused");

    const parsed = validateAccountInput(form, today);
    if (!parsed.ok) {
      for (const [snake, camel] of userAccountFields) {
        if (!fieldErrors[snake] && parsed.errors[camel]) {
          fieldErrors[snake] = toAdminErrorCode(parsed.errors[camel]);
        }
      }
    }

    if (Object.keys(fieldErrors).length > 0 || !parsed.ok) {
      return { ok: false, fieldErrors };
    }

    const normalized: Record<string, AdminValue> = {};
    for (const key of ["active", "admin"] as const) {
      if (key in values) normalized[key] = values[key] as boolean;
    }
    for (const [snake, camel] of userAccountFields) {
      if (snake in values) {
        normalized[snake] = parsed.input[camel];
      }
    }
    return { ok: true, values: normalized };
  }

  if (model === "tracks") {
    const merged: Record<string, unknown> = {
      ...(options.existing ?? {}),
      ...values,
    };
    try {
      const parsed = validateTrackInput(merged);
      return {
        ok: true,
        values: {
          name: parsed.name,
          description: parsed.description,
          activity: parsed.activity,
          difficulty: parsed.difficulty,
          visibility: parsed.visibility,
          tags: parsed.tags,
        },
      };
    } catch (error) {
      if (error instanceof TrackError && error.fieldErrors) {
        const fieldErrors: AdminFieldErrors = {};
        for (const [key, code] of Object.entries(error.fieldErrors)) {
          if (code) fieldErrors[key] = toAdminErrorCode(code);
        }
        if (
          fieldErrors.difficulty === "required" &&
          merged.difficulty !== undefined &&
          merged.difficulty !== null &&
          merged.difficulty !== ""
        ) {
          fieldErrors.difficulty = "invalid";
        }
        return { ok: false, fieldErrors };
      }
      return { ok: false, fieldErrors: {} };
    }
  }

  return { ok: false, fieldErrors: {} };
}

export function parseAdminFieldErrors(
  value: unknown,
  model?: string,
): AdminFieldErrors | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const allowed = model ? adminEditableFields[model] : undefined;
  const result: AdminFieldErrors = {};
  for (const [key, rawCode] of Object.entries(value)) {
    if (allowed && !allowed.includes(key)) continue;
    if (isAdminFieldErrorCode(rawCode)) {
      result[key] = rawCode;
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}
