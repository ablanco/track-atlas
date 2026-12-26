import assert from "node:assert/strict";
import { test } from "node:test";
import { TRACK_LIMITS, trimmedCodePointLength } from "../../tracks/validation";
import { DISCUSSION_LIMITS } from "../../tracks/comment-types";
import {
  getCounterAnnouncement,
  getCounterState,
  type CounterStatus,
} from "../../lib/input-counter";

test("TRACK_LIMITS and DISCUSSION_LIMITS are frozen with server-aligned bounds", () => {
  assert.equal(Object.isFrozen(TRACK_LIMITS), true);
  assert.deepEqual(TRACK_LIMITS, {
    name: 200,
    description: 5000,
    tags: 10,
    tagLength: 30,
    tagKeyLength: 120,
  });

  assert.equal(Object.isFrozen(DISCUSSION_LIMITS), true);
  assert.deepEqual(DISCUSSION_LIMITS, {
    text: 2000,
  });
});

test("trimmedCodePointLength trims whitespace and counts Unicode code points", () => {
  assert.equal(trimmedCodePointLength(""), 0);
  assert.equal(trimmedCodePointLength("   \n\t  "), 0);
  assert.equal(trimmedCodePointLength("  Ridge loop  "), 10);
  assert.equal(trimmedCodePointLength("🥾".repeat(200)), 200);
  assert.equal(trimmedCodePointLength(` ${"🥾".repeat(200)} `), 200);
  assert.equal(trimmedCodePointLength(" 💚".repeat(1000) + " "), 1999);
  assert.equal(trimmedCodePointLength("Line 1\nLine 2"), 13);
});

test("getCounterState classifies normal, approaching, limit, and exceeded bands", () => {
  assert.deepEqual(getCounterState(0, TRACK_LIMITS.name), {
    status: "normal",
    remaining: 200,
    excess: 0,
    threshold: 160,
  });
  assert.deepEqual(getCounterState(159, TRACK_LIMITS.name), {
    status: "normal",
    remaining: 41,
    excess: 0,
    threshold: 160,
  });
  assert.deepEqual(getCounterState(160, TRACK_LIMITS.name), {
    status: "approaching",
    remaining: 40,
    excess: 0,
    threshold: 160,
  });
  assert.deepEqual(getCounterState(199, TRACK_LIMITS.name), {
    status: "approaching",
    remaining: 1,
    excess: 0,
    threshold: 160,
  });
  assert.deepEqual(getCounterState(200, TRACK_LIMITS.name), {
    status: "limit",
    remaining: 0,
    excess: 0,
    threshold: 160,
  });
  assert.deepEqual(getCounterState(205, TRACK_LIMITS.name), {
    status: "exceeded",
    remaining: 0,
    excess: 5,
    threshold: 160,
  });

  // Tag count (max 10 -> threshold 8) and tag length (max 30 -> threshold 24).
  assert.equal(getCounterState(7, TRACK_LIMITS.tags).status, "normal");
  assert.equal(getCounterState(8, TRACK_LIMITS.tags).status, "approaching");
  assert.equal(getCounterState(10, TRACK_LIMITS.tags).status, "limit");
  assert.equal(getCounterState(11, TRACK_LIMITS.tags).status, "exceeded");

  assert.equal(getCounterState(23, TRACK_LIMITS.tagLength).status, "normal");
  assert.equal(
    getCounterState(24, TRACK_LIMITS.tagLength).status,
    "approaching",
  );
  assert.equal(getCounterState(30, TRACK_LIMITS.tagLength).status, "limit");
  assert.equal(getCounterState(31, TRACK_LIMITS.tagLength).status, "exceeded");

  // Ceiling threshold and boundary when threshold equals max.
  assert.deepEqual(getCounterState(2, 3, 0.5), {
    status: "approaching",
    remaining: 1,
    excess: 0,
    threshold: 2,
  });
  assert.deepEqual(getCounterState(1, 1), {
    status: "limit",
    remaining: 0,
    excess: 0,
    threshold: 1,
  });
  assert.deepEqual(getCounterState(-5, 10), {
    status: "normal",
    remaining: 10,
    excess: 0,
    threshold: 8,
  });
});

test("getCounterAnnouncement stays silent on mount and within the same band", () => {
  for (const [count, expectedStatus] of [
    [0, "normal"],
    [180, "approaching"],
    [200, "limit"],
    [205, "exceeded"],
  ] as const) {
    const mountState = getCounterState(count, TRACK_LIMITS.name);
    assert.equal(mountState.status, expectedStatus);
    // Initialized with mount status -> no spurious announcement.
    assert.equal(getCounterAnnouncement(mountState.status, mountState), null);
  }

  // Consecutive keystrokes inside approaching or exceeded stay silent.
  assert.equal(
    getCounterAnnouncement("approaching", getCounterState(161, 200)),
    null,
  );
  assert.equal(
    getCounterAnnouncement("approaching", getCounterState(199, 200)),
    null,
  );
  assert.equal(
    getCounterAnnouncement("exceeded", getCounterState(202, 200)),
    null,
  );
  assert.equal(
    getCounterAnnouncement("normal", getCounterState(50, 200)),
    null,
  );
});

test("getCounterAnnouncement fires only on threshold transitions and clears on normal", () => {
  // Entering approaching from normal or exceeded announces remaining.
  assert.deepEqual(
    getCounterAnnouncement("normal", getCounterState(160, 200)),
    { kind: "approaching", remaining: 40, excess: 0 },
  );
  assert.deepEqual(
    getCounterAnnouncement("exceeded", getCounterState(195, 200)),
    { kind: "approaching", remaining: 5, excess: 0 },
  );

  // Stepping back from limit to approaching clears silently so re-hitting limit announces.
  assert.deepEqual(getCounterAnnouncement("limit", getCounterState(199, 200)), {
    kind: "clear",
  });

  // Entering limit from any other band announces limit.
  for (const previous of [
    "normal",
    "approaching",
    "exceeded",
  ] as CounterStatus[]) {
    assert.deepEqual(
      getCounterAnnouncement(previous, getCounterState(200, 200)),
      { kind: "limit", remaining: 0, excess: 0 },
    );
  }

  // Entering exceeded from any other band announces excess.
  for (const previous of [
    "normal",
    "approaching",
    "limit",
  ] as CounterStatus[]) {
    assert.deepEqual(
      getCounterAnnouncement(previous, getCounterState(203, 200)),
      { kind: "exceeded", remaining: 0, excess: 3 },
    );
  }

  // Returning to normal from any other band clears the live region silently.
  for (const previous of [
    "approaching",
    "limit",
    "exceeded",
  ] as CounterStatus[]) {
    assert.deepEqual(
      getCounterAnnouncement(previous, getCounterState(159, 200)),
      { kind: "clear" },
    );
  }
});
