import assert from "node:assert/strict";
import { test } from "node:test";
import {
  loadRenewalPageState,
  resolveRenewalPage,
} from "../../legal/renewal-page";

class RedirectSignal extends Error {
  constructor(readonly destination: string) {
    super(`NEXT_REDIRECT:${destination}`);
  }
}

function throwRedirect(destination: string): never {
  throw new RedirectSignal(destination);
}

test("accept-legal returns unavailable when getDb throws without redirecting", async () => {
  let redirected = false;
  const state = await resolveRenewalPage({
    locale: "en",
    token: "token",
    returnTo: "/en/settings",
    getDb: () => {
      throw new Error("DATABASE_URL missing");
    },
    findSessionIdentity: async () => {
      throw new Error("should not query identity");
    },
    findSessionUser: async () => {
      throw new Error("should not query user");
    },
    redirect: (destination): never => {
      redirected = true;
      throw new RedirectSignal(destination);
    },
  });

  assert.equal(redirected, false);
  assert.deepEqual(state, { status: "unavailable" });
});

test("accept-legal returns unavailable when findSessionIdentity throws without calling findSessionUser or redirect", async () => {
  let userChecked = false;
  let redirected = false;
  const state = await resolveRenewalPage({
    locale: "es",
    token: "token",
    returnTo: "/es/settings",
    getDb: () => ({}),
    findSessionIdentity: async () => {
      throw new Error("connection refused");
    },
    findSessionUser: async () => {
      userChecked = true;
      return null;
    },
    redirect: (destination): never => {
      redirected = true;
      throw new RedirectSignal(destination);
    },
  });

  assert.equal(userChecked, false);
  assert.equal(redirected, false);
  assert.deepEqual(state, { status: "unavailable" });
});

test("accept-legal returns unavailable when findSessionUser throws without redirecting", async () => {
  let redirected = false;
  const state = await resolveRenewalPage({
    locale: "fr",
    token: "token",
    returnTo: "/fr/settings",
    getDb: () => ({}),
    findSessionIdentity: async () => ({ userId: "user-1" }),
    findSessionUser: async () => {
      throw new Error("query timeout");
    },
    redirect: (destination): never => {
      redirected = true;
      throw new RedirectSignal(destination);
    },
  });

  assert.equal(redirected, false);
  assert.deepEqual(state, { status: "unavailable" });
});

test("accept-legal propagates redirect to localized home outside try/catch when unauthenticated", async () => {
  let userChecked = false;
  await assert.rejects(
    () =>
      resolveRenewalPage({
        locale: "es",
        token: undefined,
        returnTo: "/es/settings",
        getDb: () => ({}),
        findSessionIdentity: async () => null,
        findSessionUser: async () => {
          userChecked = true;
          return null;
        },
        redirect: throwRedirect,
      }),
    (error: unknown) =>
      error instanceof RedirectSignal && error.destination === "/es",
  );
  assert.equal(userChecked, false);
});

test("accept-legal propagates redirect to sanitized returnTo outside try/catch when user already accepted", async () => {
  await assert.rejects(
    () =>
      resolveRenewalPage({
        locale: "en",
        token: "token",
        returnTo: "/en/settings",
        getDb: () => ({}),
        findSessionIdentity: async () => ({ userId: "user-1" }),
        findSessionUser: async () => ({ userId: "user-1" }),
        redirect: throwRedirect,
      }),
    (error: unknown) =>
      error instanceof RedirectSignal && error.destination === "/en/settings",
  );

  await assert.rejects(
    () =>
      resolveRenewalPage({
        locale: "en",
        token: "token",
        returnTo: "https://evil.test",
        getDb: () => ({}),
        findSessionIdentity: async () => ({ userId: "user-1" }),
        findSessionUser: async () => ({ userId: "user-1" }),
        redirect: throwRedirect,
      }),
    (error: unknown) =>
      error instanceof RedirectSignal && error.destination === "/en",
  );
});

test("accept-legal returns ready with sanitized destination when pending acceptance", async () => {
  const state = await resolveRenewalPage({
    locale: "de",
    token: "token",
    returnTo: "/de/tracks?activity=hiking",
    getDb: () => ({}),
    findSessionIdentity: async () => ({ userId: "user-1" }),
    findSessionUser: async () => null,
    redirect: throwRedirect,
  });

  assert.deepEqual(state, {
    status: "ready",
    destination: "/de/tracks?activity=hiking",
  });
});

test("loadRenewalPageState reports redirect state directly without executing redirect", async () => {
  const state = await loadRenewalPageState({
    locale: "it",
    token: undefined,
    returnTo: undefined,
    getDb: () => ({}),
    findSessionIdentity: async () => null,
    findSessionUser: async () => null,
  });

  assert.deepEqual(state, { status: "redirect", destination: "/it" });
});
