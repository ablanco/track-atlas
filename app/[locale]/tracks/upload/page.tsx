import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { getDb } from "@/db";
import { getSettingsProfile } from "@/auth/settings";
import { getCurrentUser, SESSION_COOKIE_NAME } from "@/auth/session";
import { Link } from "@/i18n/navigation";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { UploadLogin } from "@/components/upload-login";
import { getAuthLabels } from "@/components/auth-labels";
import { EmailConfirmation } from "@/app/[locale]/settings/email-confirmation";
import { getEmailConfig } from "@/email/config";
import { readEmailCooldown, getEmailRateKey } from "@/auth/email-rate-limit";
import { UploadForm } from "./upload-form";
import { ConfirmationCheck } from "./confirmation-check";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Tracks");
  return {
    title: `${t("title")} — Track Atlas`,
    robots: { index: false, follow: false },
  };
}
async function EligibleUpload() {
  await connection();
  const t = await getTranslations("Tracks");
  const locale = await getLocale();
  let profile;
  try {
    profile = await getSettingsProfile(
      getDb(),
      (await cookies()).get(SESSION_COOKIE_NAME)?.value,
    );
  } catch {
    return (
      <Alert
        variant="destructive"
        className="mt-7 border-destructive/40 bg-destructive/5"
      >
        {t("errors.unavailable")}
      </Alert>
    );
  }
  const identity = await getCurrentUser();
  if (!profile || !identity)
    return (
      <div className="mt-7 space-y-4">
        <p className="max-w-prose text-pretty">{t("guest")}</p>
        <UploadLogin locale={locale} labels={await getAuthLabels()} />
        <Link
          className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors duration-200 ease-out hover:text-foreground"
          href="/signup?intent=upload"
        >
          {t("signup")}
        </Link>
      </div>
    );
  if (!profile.emailConfirmed) {
    let cooldown = 0;
    try {
      cooldown = await readEmailCooldown(
        getDb(),
        "email-confirmation",
        await getEmailRateKey(
          getDb(),
          profile.email,
          getEmailConfig().rateSecret,
        ),
      );
    } catch {
      /* The resend action still enforces server-side limits. */
    }
    return (
      <div className="mt-7 space-y-4">
        <p className="max-w-prose text-pretty">{t("unconfirmed")}</p>
        <EmailConfirmation locale={locale} initialCooldownSeconds={cooldown} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <ConfirmationCheck />
          <Link
            className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors duration-200 ease-out hover:text-foreground"
            href="/settings"
          >
            {t("settings")}
          </Link>
        </div>
      </div>
    );
  }
  return <UploadForm ownerId={identity.userId} />;
}
export default async function UploadPage() {
  const t = await getTranslations("Tracks");
  const nav = await getTranslations("Navigation");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-2xl flex-1 px-5 pt-8 pb-16 sm:px-8 sm:pt-12 sm:pb-20"
    >
      <Link
        href="/tracks"
        className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors duration-200 ease-out hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <ArrowLeftIcon size={16} aria-hidden="true" focusable="false" />
        {nav("explore")}
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight text-balance">
        {t("title")}
      </h1>
      <p className="mt-3 max-w-prose text-sm text-pretty text-muted-foreground">
        {t("intro")}
      </p>
      <Suspense
        fallback={
          <div role="status" className="mt-8 space-y-6">
            <span className="sr-only">{t("loading")}</span>
            <div className="space-y-2" aria-hidden="true">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-11 w-full rounded-md" />
            </div>
            <div className="space-y-2" aria-hidden="true">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-28 w-full rounded-md" />
            </div>
            <div className="space-y-2" aria-hidden="true">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-11 w-full rounded-md" />
            </div>
            <div
              className="grid grid-cols-2 gap-3 sm:grid-cols-4"
              aria-hidden="true"
            >
              {[0, 1, 2, 3].map((index) => (
                <Skeleton key={index} className="h-28 rounded-lg" />
              ))}
            </div>
          </div>
        }
      >
        <EligibleUpload />
      </Suspense>
    </main>
  );
}
