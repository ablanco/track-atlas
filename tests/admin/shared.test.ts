import assert from "node:assert/strict";
import { test } from "node:test";
import { adminModels } from "../../admin/models";
import type { AdminRecord } from "../../admin/types";
import {
  adminControlClass,
  buildAdminDetailHref,
  buildAdminEndpoint,
  buildAdminHref,
  buildAdminListHref,
  buildAdminRelatedHref,
  formatAdminField,
  formatAdminMessage,
  formatAdminModelName,
  formatAdminRowLabel,
  formatAdminStorageSize,
  formatAdminValidationError,
  formatAdminValue,
  getAdminConfirmConsequenceKey,
  getAdminModelColumns,
  getAdminOverviewCardKey,
  parseAdminEditFormValues,
  parseAdminRoute,
  type AdminTranslator,
} from "../../components/admin/shared";

function makeTranslator(entries: Record<string, string>): AdminTranslator {
  const t = ((key: string) => entries[key] ?? key) as AdminTranslator;
  t.has = (key: string) => Object.hasOwn(entries, key);
  return t;
}

test("parseAdminRoute parses overview, list, encoded detail, and unknown routes", () => {
  assert.deepEqual(parseAdminRoute("/admin"), {
    model: undefined,
    id: undefined,
    valid: false,
    registry: undefined,
  });

  const usersList = parseAdminRoute("/admin/users");
  assert.equal(usersList.model, "users");
  assert.equal(usersList.id, undefined);
  assert.equal(usersList.valid, true);
  assert.equal(usersList.registry, adminModels.users);

  const compositeId = JSON.stringify(["track-1", "0"]);
  const detail = parseAdminRoute(
    `/admin/track_tags/${encodeURIComponent(compositeId)}`,
  );
  assert.equal(detail.model, "track_tags");
  assert.equal(detail.id, compositeId);
  assert.equal(detail.valid, true);
  assert.equal(detail.registry, adminModels.track_tags);

  const unknown = parseAdminRoute("/admin/not_a_model");
  assert.equal(unknown.model, "not_a_model");
  assert.equal(unknown.id, undefined);
  assert.equal(unknown.valid, false);
  assert.equal(unknown.registry, undefined);
});

test("buildAdminEndpoint builds overview, list, and detail API URLs", () => {
  assert.equal(
    buildAdminEndpoint(undefined, undefined, new URLSearchParams()),
    "/api/admin/overview?",
  );

  assert.equal(
    buildAdminEndpoint(
      "tracks",
      undefined,
      new URLSearchParams({ activity: "hiking", page: "2" }),
    ),
    "/api/admin/tracks?activity=hiking&page=2",
  );

  assert.equal(
    buildAdminEndpoint(
      "track_data",
      '["t-1"]',
      new URLSearchParams({ back: "q=ridge" }),
    ),
    `/api/admin/track_data/${encodeURIComponent('["t-1"]')}?page=1&pageSize=25`,
  );

  assert.equal(
    buildAdminEndpoint(
      "track_data",
      '["t-1"]',
      new URLSearchParams({ page: "3", pageSize: "50", extra: "ignored" }),
    ),
    `/api/admin/track_data/${encodeURIComponent('["t-1"]')}?page=3&pageSize=50`,
  );
});

test("admin href builders update, remove, and encode route queries cleanly", () => {
  assert.equal(
    buildAdminHref(
      "/admin/tracks",
      new URLSearchParams({ activity: "hiking", page: "3" }),
      { pageSize: "50", page: "1", activity: "" },
    ),
    "/admin/tracks?page=1&pageSize=50",
  );

  assert.equal(buildAdminListHref("users", ""), "/admin/users");
  assert.equal(
    buildAdminListHref("users", "active=true&page=2"),
    "/admin/users?active=true&page=2",
  );

  assert.equal(
    buildAdminDetailHref(
      "/admin/tracks",
      '["abc"]',
      new URLSearchParams({ activity: "hiking" }),
    ),
    `/admin/tracks/${encodeURIComponent('["abc"]')}?back=activity%3Dhiking`,
  );

  assert.equal(
    buildAdminRelatedHref("users", '["u-1"]'),
    `/admin/users/${encodeURIComponent('["u-1"]')}`,
  );
});

test("formatting helpers translate known keys and fall back safely", () => {
  const t = makeTranslator({
    "errors.forbidden": "Forbidden",
    "errors.unavailable": "Service unavailable",
    "fields.created_at": "Created at",
    "models.tracks": "Tracks",
    yes: "Yes",
    no: "No",
    "options.hiking": "Hiking",
  });

  assert.equal(formatAdminMessage(t, "forbidden"), "Forbidden");
  assert.equal(formatAdminMessage(t, "unknownCode"), "Service unavailable");

  assert.equal(formatAdminField(t, "created_at"), "Created at");
  assert.equal(formatAdminField(t, "custom_field_name"), "custom field name");

  assert.equal(formatAdminModelName(t, "tracks"), "Tracks");
  assert.equal(formatAdminModelName(t, "unknown_model"), "unknown_model");

  assert.equal(formatAdminValue(t, null), "—");
  assert.equal(formatAdminValue(t, undefined), "—");
  assert.equal(formatAdminValue(t, true), "Yes");
  assert.equal(formatAdminValue(t, false), "No");
  assert.equal(formatAdminValue(t, ["a", "b"]), '["a","b"]');
  assert.equal(formatAdminValue(t, "hiking", "activity"), "Hiking");
  assert.equal(formatAdminValue(t, "hiking", "name"), "hiking");
  assert.equal(formatAdminValue(t, "unmapped", "activity"), "unmapped");
  assert.equal(formatAdminValue(t, 42, "difficulty"), "42");
});

test("formatAdminRowLabel follows name, email, text, values.id, record.id precedence", () => {
  const base: AdminRecord = {
    id: '["fallback"]',
    values: {},
    related: [],
    selectable: true,
  };
  assert.equal(formatAdminRowLabel(base), '["fallback"]');
  assert.equal(
    formatAdminRowLabel({ ...base, values: { id: "row-id" } }),
    "row-id",
  );
  assert.equal(
    formatAdminRowLabel({
      ...base,
      values: { id: "row-id", text: "Comment body" },
    }),
    "Comment body",
  );
  assert.equal(
    formatAdminRowLabel({
      ...base,
      values: { id: "row-id", text: "Comment body", email: "a@example.test" },
    }),
    "a@example.test",
  );
  assert.equal(
    formatAdminRowLabel({
      ...base,
      values: {
        id: "row-id",
        text: "Comment body",
        email: "a@example.test",
        name: "Ridge loop",
      },
    }),
    "Ridge loop",
  );
});

test("formatAdminStorageSize formats zero, bytes, kilobytes, and megabytes in narrow units", () => {
  const expectedZero = new Intl.NumberFormat("en", {
    style: "unit",
    unit: "byte",
    unitDisplay: "narrow",
    maximumFractionDigits: 1,
  }).format(0);
  assert.equal(formatAdminStorageSize(0, "en"), expectedZero);
  assert.equal(formatAdminStorageSize(undefined, "en"), expectedZero);

  const expectedKb = new Intl.NumberFormat("en", {
    style: "unit",
    unit: "kilobyte",
    unitDisplay: "narrow",
    maximumFractionDigits: 1,
  }).format(2.5);
  assert.equal(formatAdminStorageSize("2500", "en"), expectedKb);

  const expectedMb = new Intl.NumberFormat("en", {
    style: "unit",
    unit: "megabyte",
    unitDisplay: "narrow",
    maximumFractionDigits: 1,
  }).format(1.5);
  assert.equal(formatAdminStorageSize(1_500_000, "en"), expectedMb);
});

test("overview card, consequence key, and model column helpers return expected values", () => {
  assert.equal(
    getAdminOverviewCardKey({ model: "users", filters: {}, count: 10 }),
    "stats.totalUsers",
  );
  assert.equal(
    getAdminOverviewCardKey({
      model: "users",
      filters: { active: "true" },
      count: 8,
    }),
    "stats.activeUsers",
  );
  assert.equal(
    getAdminOverviewCardKey({ model: "tracks", filters: {}, count: 5 }),
    "stats.totalTracks",
  );
  assert.equal(
    getAdminOverviewCardKey({
      model: "tracks",
      filters: { visibility: "public" },
      count: 3,
    }),
    "stats.publicTracks",
  );

  assert.equal(
    getAdminConfirmConsequenceKey({
      model: "users",
      operation: "update",
      ids: ["1"],
    }),
    "updateConsequences",
  );
  assert.equal(
    getAdminConfirmConsequenceKey({
      model: "track_comments",
      operation: "update",
      ids: ["1"],
    }),
    "discussionUpdateConsequences",
  );
  assert.equal(
    getAdminConfirmConsequenceKey({
      model: "track_comment_replies",
      operation: "update",
      ids: ["1"],
    }),
    "discussionUpdateConsequences",
  );
  assert.equal(
    getAdminConfirmConsequenceKey({
      model: "sessions",
      operation: "revoke",
      ids: ["1"],
    }),
    "revokeConsequences",
  );
  assert.equal(
    getAdminConfirmConsequenceKey({
      model: "track_comments",
      operation: "delete",
      ids: ["1"],
    }),
    "commentDeleteConsequences",
  );
  assert.equal(
    getAdminConfirmConsequenceKey({
      model: "track_comment_replies",
      operation: "delete",
      ids: ["1"],
    }),
    "replyDeleteConsequences",
  );
  assert.equal(
    getAdminConfirmConsequenceKey({
      model: "tracks",
      operation: "delete",
      ids: ["1"],
    }),
    "deleteConsequences",
  );

  assert.deepEqual(getAdminModelColumns("users", adminModels.users.fields), [
    "first_name",
    "last_name",
    "email",
    "active",
    "admin",
    "email_confirmed",
    "created_at",
  ]);
  assert.deepEqual(
    getAdminModelColumns("track_tags", adminModels.track_tags.fields),
    adminModels.track_tags.fields,
  );
});

test("parseAdminEditFormValues coerces editable fields per model", () => {
  const userForm = new FormData();
  userForm.set("first_name", "Ada");
  userForm.set("last_name", "Lovelace");
  userForm.set("display_name", "");
  userForm.set("date_of_birth", "1990-01-01");
  userForm.set("email", "ada@example.test");
  userForm.set("active", "true");
  userForm.set("admin", "false");

  assert.deepEqual(parseAdminEditFormValues("users", userForm), {
    first_name: "Ada",
    last_name: "Lovelace",
    display_name: null,
    date_of_birth: "1990-01-01",
    email: "ada@example.test",
    active: true,
    admin: false,
  });

  const trackForm = new FormData();
  trackForm.set("name", "Alpine pass");
  trackForm.set("description", "Steep climb");
  trackForm.set("activity", "hiking");
  trackForm.set("difficulty", "4");
  trackForm.set("visibility", "public");
  trackForm.set("tags", " ridge \n\n summit \n");

  assert.deepEqual(parseAdminEditFormValues("tracks", trackForm), {
    name: "Alpine pass",
    description: "Steep climb",
    activity: "hiking",
    difficulty: 4,
    visibility: "public",
    tags: ["ridge", "summit"],
  });
});

test("adminControlClass preserves light/dark surface and aria-invalid tokens", () => {
  assert.match(adminControlClass, /\bbg-card\b/);
  assert.match(adminControlClass, /\bdark:bg-input\/30\b/);
  assert.match(adminControlClass, /\bborder-input\b/);
  assert.match(adminControlClass, /\bshadow-xs\b/);
  assert.match(adminControlClass, /\baria-invalid:border-destructive\b/);
});

test("formatAdminValidationError translates known codes and falls back to invalid", () => {
  const t = makeTranslator({
    "validation.required": "Required",
    "validation.invalid": "Invalid",
  });
  assert.equal(formatAdminValidationError(t, "required"), "Required");
  assert.equal(formatAdminValidationError(t, "unknown"), "Invalid");
});

test("parseAdminEditFormValues returns null for blank difficulty and preserves invalid boolean text", () => {
  const trackForm = new FormData();
  trackForm.set("name", "Trail");
  trackForm.set("description", "Desc");
  trackForm.set("activity", "hiking");
  trackForm.set("difficulty", "");
  trackForm.set("visibility", "public");
  trackForm.set("tags", "");
  assert.equal(parseAdminEditFormValues("tracks", trackForm).difficulty, null);

  const userForm = new FormData();
  userForm.set("active", "maybe");
  userForm.set("admin", "false");
  const parsedUser = parseAdminEditFormValues("users", userForm);
  assert.equal(parsedUser.active, "maybe");
  assert.equal(parsedUser.admin, false);
});
