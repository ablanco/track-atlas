"use server";

import { hasUploadIntent, UPLOAD_INTENT_COOKIE } from "@/auth/upload-intent";
import { RedirectType, redirect } from "next/navigation";
import { safeLegalDestination } from "@/legal/destination";
import { findSessionUser } from "@/auth/session-store";
import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { getCaptchaSecret, verifyAuthCaptcha } from "@/auth/captcha";
import {
  handleLogin,
  shouldRedirectHomeAfterLogin,
  type LoginActionState,
} from "@/auth/login-action";
import { loginUser } from "@/auth/login";
import { handleLogout, type LogoutActionState } from "@/auth/logout-action";
import { revokeSession, isSessionToken } from "@/auth/session-store";
import { SESSION_COOKIE_NAME, sessionCookieOptions } from "@/auth/session";

export async function login(
  locale: string,
  _previous: LoginActionState,
  form: FormData,
): Promise<LoginActionState> {
  const result = await handleLogin(locale, form, {
    verifyCaptcha: (form) =>
      verifyAuthCaptcha(getDb(), form, getCaptchaSecret(), "login"),
    authenticate: async (input) =>
      loginUser(
        getDb(),
        input,
        (await cookies()).get(SESSION_COOKIE_NAME)?.value,
      ),
    setSession: async ({ token, expiresAt }) => {
      if (hasUploadIntent(form.get("intent")))
        (await cookies()).set(UPLOAD_INTENT_COOKIE, "upload", {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 86400,
        });
      (await cookies()).set(
        SESSION_COOKIE_NAME,
        token,
        sessionCookieOptions(expiresAt, process.env.NODE_ENV === "production"),
      );
    },
  });
  if (result.success) {
    const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
    if (!(await findSessionUser(getDb(), token))) {
      const destination = hasUploadIntent(form.get("intent"))
        ? `/${locale}/tracks/upload`
        : safeLegalDestination(form.get("returnTo"), locale);
      redirect(
        `/${locale}/accept-legal?returnTo=${encodeURIComponent(destination)}`,
      );
    }
    if (shouldRedirectHomeAfterLogin(form.get("returnTo")))
      redirect(`/${locale}`, RedirectType.replace);
  }
  return result;
}

export async function logout(): Promise<LogoutActionState> {
  return handleLogout({
    revokeCurrent: async () => {
      const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
      if (isSessionToken(token)) await revokeSession(getDb(), token);
    },
    clearSession: async () => {
      (await cookies()).delete(SESSION_COOKIE_NAME);
    },
  });
}

export async function retryAuth(): Promise<void> {
  refresh();
}
