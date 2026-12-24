import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/db";
import { SESSION_COOKIE_NAME } from "@/auth/session";
import { findSessionIdentity, findSessionUser } from "@/auth/session-store";
import { legalDocuments } from "@/legal/documents";
import { safeLegalDestination } from "@/legal/destination";
import { Skeleton } from "@/components/ui/skeleton";
import { AcceptanceForm } from "./acceptance-form";
export async function generateMetadata() {
  const t = await getTranslations("LegalRenewal");
  return {
    title: `${t("title")} — Track Atlas`,
    robots: { index: false, follow: false },
  };
}
async function Renewal({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const locale = await getLocale();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!(await findSessionIdentity(getDb(), token))) redirect(`/${locale}`);
  const destination = safeLegalDestination(
    (await searchParams).returnTo,
    locale,
  );
  if (await findSessionUser(getDb(), token)) redirect(destination);
  const t = await getTranslations("LegalRenewal");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-2xl flex-1 px-5 pt-10 pb-16 sm:px-8 sm:pt-14 sm:pb-20"
    >
      <h1 className="text-3xl font-semibold tracking-tight text-balance">
        {t("title")}
      </h1>
      <p className="mt-3 max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground">
        {t("description")}
      </p>
      <AcceptanceForm
        locale={locale}
        returnTo={destination}
        versions={{
          termsVersion: legalDocuments.terms.currentVersion,
          privacyVersion: legalDocuments.privacy.currentVersion,
        }}
      />
    </main>
  );
}
export default async function AcceptancePage(props: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const t = await getTranslations("AccountEmails.ui");
  return (
    <Suspense
      fallback={
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-2xl flex-1 px-5 pt-10 pb-16 sm:px-8 sm:pt-14 sm:pb-20"
        >
          <div role="status" className="space-y-6">
            <span className="sr-only">{t("loading")}</span>
            <div className="space-y-3">
              <Skeleton className="h-9 w-3/4 max-w-md" />
              <Skeleton className="h-4 w-full max-w-[65ch]" />
              <Skeleton className="h-4 w-4/5 max-w-[65ch]" />
            </div>
            <div className="space-y-4 pt-2">
              <div className="flex items-center gap-3">
                <Skeleton className="size-5 shrink-0" />
                <Skeleton className="h-5 w-64" />
              </div>
              <div className="flex items-center gap-3">
                <Skeleton className="size-5 shrink-0" />
                <Skeleton className="h-5 w-72" />
              </div>
              <Skeleton className="h-11 w-48" />
            </div>
          </div>
        </main>
      }
    >
      <Renewal {...props} />
    </Suspense>
  );
}
