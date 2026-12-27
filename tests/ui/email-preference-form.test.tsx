import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import enMessages from "@/messages/en.json";
import esMessages from "@/messages/es.json";
import {
  EmailPreferenceForm,
  classifyEmailPreferenceError,
  loadEmailPreferences,
  normalizeEmailPreferences,
  saveEmailPreferences,
  subscribePreferenceLifecycle,
  type EmailPreferenceValues,
} from "@/app/[locale]/settings/email-preference-form";
import { DiscussionPreferences } from "@/app/[locale]/settings/discussion-preferences";
import { DigestPreferences } from "@/app/[locale]/settings/digest-preferences";

test("normalizeEmailPreferences preserves explicit locale and falls back to supported siteLocale or en", () => {
  assert.deepEqual(
    normalizeEmailPreferences({ enabled: true, locale: "fr" }, "es"),
    { enabled: true, locale: "fr" },
  );
  assert.deepEqual(
    normalizeEmailPreferences({ enabled: false, locale: null }, "es"),
    { enabled: false, locale: "es" },
  );
  assert.deepEqual(
    normalizeEmailPreferences({ enabled: true, locale: null }, "pt"),
    { enabled: true, locale: "pt" },
  );
  assert.deepEqual(
    normalizeEmailPreferences({ enabled: true, locale: null }, "xx"),
    { enabled: true, locale: "en" },
  );
});

test("classifyEmailPreferenceError distinguishes unauthorized from unavailable", () => {
  assert.equal(
    classifyEmailPreferenceError(new Error("unauthorized")),
    "unauthorized",
  );
  assert.equal(
    classifyEmailPreferenceError(new Error("unavailable")),
    "unavailable",
  );
  assert.equal(
    classifyEmailPreferenceError(new Error("network failure")),
    "unavailable",
  );
  assert.equal(classifyEmailPreferenceError("unauthorized"), "unavailable");
  assert.equal(classifyEmailPreferenceError(null), "unavailable");
});

test("loadEmailPreferences sends no-store GET with abort signal and normalizes null locale", async () => {
  const calls: Array<{ input: unknown; init: RequestInit | undefined }> = [];
  const controller = new AbortController();

  const result = await loadEmailPreferences({
    endpoint: "/api/discussion-preferences",
    siteLocale: "de",
    signal: controller.signal,
    fetchImpl: async (input, init) => {
      calls.push({ input, init });
      return new Response(JSON.stringify({ enabled: true, locale: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  assert.deepEqual(result, { enabled: true, locale: "de" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].input, "/api/discussion-preferences");
  assert.equal(calls[0].init?.cache, "no-store");
  assert.equal(calls[0].init?.signal, controller.signal);
});

test("loadEmailPreferences maps 401 to unauthorized and other HTTP failures to unavailable", async () => {
  const signal = new AbortController().signal;

  await assert.rejects(
    loadEmailPreferences({
      endpoint: "/api/digest-preferences",
      siteLocale: "en",
      signal,
      fetchImpl: async () => new Response(null, { status: 401 }),
    }),
    (err) => classifyEmailPreferenceError(err) === "unauthorized",
  );

  await assert.rejects(
    loadEmailPreferences({
      endpoint: "/api/digest-preferences",
      siteLocale: "en",
      signal,
      fetchImpl: async () => new Response(null, { status: 503 }),
    }),
    (err) => classifyEmailPreferenceError(err) === "unavailable",
  );
});

test("saveEmailPreferences sends no-store JSON PUT and maps error statuses", async () => {
  const calls: Array<{ input: unknown; init: RequestInit | undefined }> = [];
  const controller = new AbortController();
  const payload: EmailPreferenceValues = { enabled: false, locale: "it" };

  const saved = await saveEmailPreferences({
    endpoint: "/api/digest-preferences",
    data: payload,
    signal: controller.signal,
    fetchImpl: async (input, init) => {
      calls.push({ input, init });
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  assert.deepEqual(saved, payload);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].input, "/api/digest-preferences");
  assert.equal(calls[0].init?.method, "PUT");
  assert.equal(calls[0].init?.cache, "no-store");
  assert.equal(calls[0].init?.body, JSON.stringify(payload));
  assert.deepEqual(calls[0].init?.headers, {
    "Content-Type": "application/json",
  });
  assert.equal(calls[0].init?.signal, controller.signal);

  await assert.rejects(
    saveEmailPreferences({
      endpoint: "/api/discussion-preferences",
      data: payload,
      signal: controller.signal,
      fetchImpl: async () => new Response(null, { status: 401 }),
    }),
    (err) => classifyEmailPreferenceError(err) === "unauthorized",
  );

  await assert.rejects(
    saveEmailPreferences({
      endpoint: "/api/discussion-preferences",
      data: payload,
      signal: controller.signal,
      fetchImpl: async () => new Response(null, { status: 500 }),
    }),
    (err) => classifyEmailPreferenceError(err) === "unavailable",
  );
});

test("subscribePreferenceLifecycle enforces privacy discard on pagehide, visibilitychange, focus, persisted pageshow, and teardown", () => {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), {
    visibilityState: "visible" as DocumentVisibilityState,
  });
  const events: string[] = [];

  const unsubscribe = subscribePreferenceLifecycle(win, doc, {
    onHide: () => events.push("hide"),
    onRestore: () => events.push("restore"),
    onDiscard: () => events.push("discard"),
  });

  // pagehide triggers hide
  win.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(events, ["hide"]);

  // pageshow without persisted flag does not restore
  const nonPersistedShow = Object.assign(new Event("pageshow"), {
    persisted: false,
  });
  win.dispatchEvent(nonPersistedShow);
  assert.deepEqual(events, ["hide"]);

  // pageshow with persisted flag triggers restore when visible
  const persistedShow = Object.assign(new Event("pageshow"), {
    persisted: true,
  });
  win.dispatchEvent(persistedShow);
  assert.deepEqual(events, ["hide", "restore"]);

  // focus triggers restore when visible
  win.dispatchEvent(new Event("focus"));
  assert.deepEqual(events, ["hide", "restore", "restore"]);

  // visibilitychange to hidden triggers hide, and focus while hidden does NOT restore
  doc.visibilityState = "hidden";
  doc.dispatchEvent(new Event("visibilitychange"));
  win.dispatchEvent(new Event("focus"));
  assert.deepEqual(events, ["hide", "restore", "restore", "hide"]);

  // visibilitychange back to visible triggers restore
  doc.visibilityState = "visible";
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.deepEqual(events, ["hide", "restore", "restore", "hide", "restore"]);

  // teardown discards state and removes all listeners
  unsubscribe();
  assert.deepEqual(events, [
    "hide",
    "restore",
    "restore",
    "hide",
    "restore",
    "discard",
  ]);

  win.dispatchEvent(new Event("pagehide"));
  win.dispatchEvent(new Event("focus"));
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.equal(events.length, 6);
});

test("DiscussionPreferences and DigestPreferences wrap EmailPreferenceForm with independent endpoints and namespaces", () => {
  const discussionEl = DiscussionPreferences();
  assert.equal(discussionEl.type, EmailPreferenceForm);
  assert.deepEqual(discussionEl.props, {
    endpoint: "/api/discussion-preferences",
    namespace: "Settings.discussion",
  });

  const digestEl = DigestPreferences();
  assert.equal(digestEl.type, EmailPreferenceForm);
  assert.deepEqual(digestEl.props, {
    endpoint: "/api/digest-preferences",
    namespace: "DigestPreferences",
  });
});

test("DiscussionPreferences and DigestPreferences render independent localized labels and accessible form structure", () => {
  const discussionEn = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
      <DiscussionPreferences />
    </NextIntlClientProvider>,
  );
  assert.match(discussionEn, /<section\b/);
  const discussionHeadingId = discussionEn.match(
    /<h2\b[^>]*id="([^"]+-title)"/,
  )?.[1];
  assert.ok(discussionHeadingId, "Expected h2 with -title id");
  assert.ok(
    discussionEn.includes(`aria-labelledby="${discussionHeadingId}"`),
    "Expected form aria-labelledby to reference the heading id",
  );
  assert.match(discussionEn, /aria-busy="false"/);
  assert.ok(discussionEn.includes(enMessages.Settings.discussion.title));
  assert.ok(discussionEn.includes(enMessages.Settings.discussion.description));
  assert.ok(discussionEn.includes(enMessages.Settings.discussion.loading));
  assert.ok(!discussionEn.includes(enMessages.DigestPreferences.title));

  const digestEs = renderToStaticMarkup(
    <NextIntlClientProvider locale="es" timeZone="UTC" messages={esMessages}>
      <DigestPreferences />
    </NextIntlClientProvider>,
  );
  assert.match(digestEs, /<section\b/);
  const digestHeadingId = digestEs.match(/<h2\b[^>]*id="([^"]+-title)"/)?.[1];
  assert.ok(digestHeadingId, "Expected h2 with -title id");
  assert.ok(
    digestEs.includes(`aria-labelledby="${digestHeadingId}"`),
    "Expected form aria-labelledby to reference the heading id",
  );
  assert.match(digestEs, /aria-busy="false"/);
  assert.ok(digestEs.includes(esMessages.DigestPreferences.title));
  assert.ok(digestEs.includes(esMessages.DigestPreferences.description));
  assert.ok(digestEs.includes(esMessages.DigestPreferences.loading));
  assert.ok(!digestEs.includes(esMessages.Settings.discussion.title));
});
