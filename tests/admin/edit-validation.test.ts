import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseAdminFieldErrors,
  validateAdminEditValues,
} from "../../admin/edit-validation";
import { AdminError } from "../../admin/types";

const validUser = {
  first_name: "Ada",
  last_name: "Lovelace",
  display_name: "Ada L.",
  date_of_birth: "1990-01-01",
  email: "ada@example.test",
  active: true,
  admin: false,
};

const validTrack = {
  name: "Alpine Pass",
  description: "Steep mountain climb with ridge views.",
  activity: "hiking",
  difficulty: 3,
  visibility: "public",
  tags: ["ridge", "summit"],
};

test("validateAdminEditValues accepts valid edits across all editable models", () => {
  const userResult = validateAdminEditValues(
    "users",
    { ...validUser, display_name: null },
    { today: "2026-06-01" },
  );
  assert.equal(userResult.ok, true);
  if (userResult.ok) {
    assert.equal(userResult.values.first_name, "Ada");
    assert.equal(userResult.values.display_name, null);
  }

  const trackResult = validateAdminEditValues("tracks", {
    ...validTrack,
    tags: [],
  });
  assert.equal(trackResult.ok, true);
  if (trackResult.ok) {
    assert.deepEqual(trackResult.values.tags, []);
  }

  const listResult = validateAdminEditValues("track_lists", {
    name: "  Weekend hikes  ",
  });
  assert.equal(listResult.ok, true);
  if (listResult.ok) {
    assert.equal(listResult.values.name, "Weekend hikes");
  }

  const photoEmpty = validateAdminEditValues("track_photos", { caption: "" });
  assert.equal(photoEmpty.ok, true);
  const photoMax = validateAdminEditValues("track_photos", {
    caption: "🏔".repeat(500),
  });
  assert.equal(photoMax.ok, true);

  for (const model of ["track_comments", "track_comment_replies"]) {
    const discussion = validateAdminEditValues(model, {
      text: "  Great trail\n😀  ",
    });
    assert.equal(discussion.ok, true);
    if (discussion.ok) {
      assert.equal(discussion.values.text, "Great trail\n😀");
    }
  }
});

test("validateAdminEditValues reports per-field errors for users", () => {
  const missing = validateAdminEditValues(
    "users",
    {
      first_name: "   ",
      last_name: "",
      display_name: "a".repeat(201),
      date_of_birth: "2026-06-02",
      email: "not-an-email",
      active: "yes",
      admin: 1,
    },
    { today: "2026-06-01" },
  );
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.deepEqual(missing.fieldErrors, {
      first_name: "required",
      last_name: "required",
      display_name: "tooLong",
      date_of_birth: "future",
      email: "invalid",
      active: "invalid",
      admin: "invalid",
    });
  }

  const invalidDateAndNullByte = validateAdminEditValues(
    "users",
    {
      ...validUser,
      first_name: "Ada\0",
      date_of_birth: "2023-02-29",
      email: `${"a".repeat(250)}@b.test`,
    },
    { today: "2026-06-01" },
  );
  assert.equal(invalidDateAndNullByte.ok, false);
  if (!invalidDateAndNullByte.ok) {
    assert.deepEqual(invalidDateAndNullByte.fieldErrors, {
      first_name: "invalid",
      date_of_birth: "invalid",
      email: "tooLong",
    });
  }

  const partialOk = validateAdminEditValues(
    "users",
    { email: "new@example.test" },
    { existing: validUser, today: "2026-06-01" },
  );
  assert.equal(partialOk.ok, true);
  if (partialOk.ok) {
    assert.deepEqual(partialOk.values, { email: "new@example.test" });
  }
});

test("validateAdminEditValues reports per-field errors for tracks", () => {
  const badTrack = validateAdminEditValues("tracks", {
    name: "   ",
    description: "x".repeat(5001),
    activity: "teleporting",
    difficulty: null,
    visibility: "secret",
    tags: Array.from({ length: 11 }, (_, i) => `tag-${i}`),
  });
  assert.equal(badTrack.ok, false);
  if (!badTrack.ok) {
    assert.deepEqual(badTrack.fieldErrors, {
      name: "required",
      description: "tooLong",
      activity: "invalid",
      difficulty: "required",
      visibility: "invalid",
      tags: "tooLong",
    });
  }

  const badDifficultyAndTag = validateAdminEditValues("tracks", {
    ...validTrack,
    difficulty: 0,
    tags: ["bad\0tag"],
  });
  assert.equal(badDifficultyAndTag.ok, false);
  if (!badDifficultyAndTag.ok) {
    assert.deepEqual(badDifficultyAndTag.fieldErrors, {
      difficulty: "invalid",
      tags: "invalid",
    });
  }

  const badDifficultyHigh = validateAdminEditValues("tracks", {
    ...validTrack,
    difficulty: 6,
    tags: ["a".repeat(31)],
  });
  assert.equal(badDifficultyHigh.ok, false);
  if (!badDifficultyHigh.ok) {
    assert.deepEqual(badDifficultyHigh.fieldErrors, {
      difficulty: "invalid",
      tags: "tooLong",
    });
  }

  for (const difficulty of [Number.NaN, false]) {
    const invalidDifficulty = validateAdminEditValues("tracks", {
      ...validTrack,
      difficulty,
    });
    assert.equal(invalidDifficulty.ok, false);
    if (!invalidDifficulty.ok) {
      assert.deepEqual(invalidDifficulty.fieldErrors, {
        difficulty: "invalid",
      });
    }
  }

  const emptyDifficulty = validateAdminEditValues("tracks", {
    ...validTrack,
    difficulty: "",
  });
  assert.equal(emptyDifficulty.ok, false);
  if (!emptyDifficulty.ok) {
    assert.deepEqual(emptyDifficulty.fieldErrors, {
      difficulty: "required",
    });
  }

  const partialTrack = validateAdminEditValues(
    "tracks",
    { name: "Renamed" },
    { existing: validTrack },
  );
  assert.equal(partialTrack.ok, true);
  if (partialTrack.ok) {
    assert.equal(partialTrack.values.name, "Renamed");
  }
});

test("validateAdminEditValues reports per-field errors for lists, photos, and discussions", () => {
  assert.deepEqual(validateAdminEditValues("track_lists", { name: "   " }), {
    ok: false,
    fieldErrors: { name: "required" },
  });
  assert.deepEqual(
    validateAdminEditValues("track_lists", { name: "a".repeat(101) }),
    { ok: false, fieldErrors: { name: "tooLong" } },
  );
  assert.deepEqual(validateAdminEditValues("track_lists", { name: "ok\0" }), {
    ok: false,
    fieldErrors: { name: "invalid" },
  });

  assert.deepEqual(
    validateAdminEditValues("track_photos", { caption: "x".repeat(501) }),
    { ok: false, fieldErrors: { caption: "tooLong" } },
  );
  assert.deepEqual(
    validateAdminEditValues("track_photos", { caption: "bad\0caption" }),
    { ok: false, fieldErrors: { caption: "invalid" } },
  );
  assert.deepEqual(validateAdminEditValues("track_photos", { caption: 42 }), {
    ok: false,
    fieldErrors: { caption: "invalid" },
  });

  for (const model of ["track_comments", "track_comment_replies"]) {
    assert.deepEqual(validateAdminEditValues(model, { text: "   " }), {
      ok: false,
      fieldErrors: { text: "required" },
    });
    assert.deepEqual(
      validateAdminEditValues(model, { text: "a".repeat(2001) }),
      { ok: false, fieldErrors: { text: "tooLong" } },
    );
    assert.deepEqual(validateAdminEditValues(model, { text: "\ud800" }), {
      ok: false,
      fieldErrors: { text: "invalid" },
    });
    assert.deepEqual(validateAdminEditValues(model, { text: "hi\0" }), {
      ok: false,
      fieldErrors: { text: "invalid" },
    });
  }

  assert.deepEqual(validateAdminEditValues("sessions", { id: "1" }), {
    ok: false,
    fieldErrors: {},
  });
});

test("parseAdminFieldErrors sanitizes server fieldErrors payloads", () => {
  assert.deepEqual(
    parseAdminFieldErrors(
      { email: "duplicate", date_of_birth: "future", unknown: "invalid" },
      "users",
    ),
    { email: "duplicate", date_of_birth: "future" },
  );
  assert.equal(parseAdminFieldErrors({ email: "unknownCode" }, "users"), null);
  assert.equal(parseAdminFieldErrors({}, "users"), null);
  assert.equal(parseAdminFieldErrors(null, "users"), null);
  assert.equal(parseAdminFieldErrors(["email"], "users"), null);
});

test("AdminError preserves optional structured fieldErrors", () => {
  const structural = new AdminError("invalidRequest");
  assert.equal(structural.code, "invalidRequest");
  assert.equal(structural.fieldErrors, undefined);

  const fieldLevel = new AdminError("invalidRequest", { text: "required" });
  assert.equal(fieldLevel.code, "invalidRequest");
  assert.deepEqual(fieldLevel.fieldErrors, { text: "required" });
});

test("handleAdminMutation returns plain invalidRequest for structural errors and fieldErrors for update conflicts", async () => {
  const { randomBytes } = await import("node:crypto");
  const { handleAdminMutation } = await import("../../admin/mutation-http");

  const token = randomBytes(32).toString("base64url");
  const origin = "https://atlas.example";
  const recordUuid = "11111111-1111-4111-8111-111111111111";

  function makeStubDb(onTransaction: () => Promise<void>) {
    return {
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            leftJoin: () => ({
              where: () => ({
                limit: async () => [
                  {
                    admin: true,
                    userId: "22222222-2222-4222-8222-222222222222",
                    firstName: "Admin",
                    lastName: "User",
                    displayName: null,
                    avatarFileId: null,
                  },
                ],
              }),
            }),
          }),
        }),
      }),
      execute: async () => ({ rows: [] }),
      transaction: async () => {
        await onTransaction();
      },
    } as never;
  }

  async function post(body: unknown, onTransaction: () => Promise<void>) {
    return handleAdminMutation(
      new Request(`${origin}/api/admin/mutations`, {
        method: "POST",
        headers: {
          origin,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      }),
      { db: makeStubDb(onTransaction), token, origin },
    );
  }

  // Structural/disallowed-field rejection omits fieldErrors.
  const structural = await post(
    {
      model: "track_lists",
      operation: "update",
      ids: [JSON.stringify([recordUuid])],
      values: { name: "x", owner_id: recordUuid },
    },
    async () => {
      throw new Error("Should not enter transaction");
    },
  );
  assert.equal(structural.status, 400);
  assert.deepEqual(await structural.json(), { error: "invalidRequest" });

  // Duplicate email unique constraint maps to { email: "duplicate" }.
  const duplicateEmail = await post(
    {
      model: "users",
      operation: "update",
      ids: [JSON.stringify([recordUuid])],
      values: { email: "taken@example.test" },
    },
    async () => {
      throw {
        cause: { code: "23505", constraint: "users_email_unique" },
      };
    },
  );
  assert.equal(duplicateEmail.status, 400);
  assert.deepEqual(await duplicateEmail.json(), {
    error: "invalidRequest",
    fieldErrors: { email: "duplicate" },
  });

  // Duplicate list name unique constraint maps to { name: "duplicate" }.
  const duplicateList = await post(
    {
      model: "track_lists",
      operation: "update",
      ids: [JSON.stringify([recordUuid])],
      values: { name: "Existing list" },
    },
    async () => {
      throw {
        code: "23505",
        constraint: "track_lists_owner_name_unique",
      };
    },
  );
  assert.equal(duplicateList.status, 400);
  assert.deepEqual(await duplicateList.json(), {
    error: "invalidRequest",
    fieldErrors: { name: "duplicate" },
  });
});
