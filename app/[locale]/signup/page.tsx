import { localizedAlternates } from "@/i18n/locales";
import { legalDocuments } from "@/legal/documents";
import { Suspense } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/auth/session";
import { Link } from "@/i18n/navigation";
import { hasUploadIntent } from "@/auth/upload-intent";
import { redirect } from "@/i18n/navigation";
import { SignupForm, type SignupLabels } from "./signup-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Signup");
  return {
    title: `${t("title")} — Track Atlas`,
    description: t("description"),
    alternates: { languages: localizedAlternates("/signup") },
  };
}

type SignupQuery = Promise<Record<string, string | string[] | undefined>>;
async function GuestForm({ searchParams }: { searchParams: SignupQuery }) {
  // Auth and displayed legal revisions must be evaluated for the actual request,
  // not a development prerender or a prefetched guest-form snapshot.
  await connection();
  const t = await getTranslations("Signup");
  const locale = await getLocale();
  const uploadIntent = hasUploadIntent((await searchParams).intent);
  let user;
  try {
    user = await getCurrentUser();
  } catch {
    return (
      <Alert variant="destructive" className="mt-7">
        <AlertDescription>{t("unavailable")}</AlertDescription>
      </Alert>
    );
  }
  if (user && uploadIntent) redirect({ href: "/tracks/upload", locale });
  if (user)
    return (
      <div className="mt-7 space-y-4">
        <p role="status" className="max-w-[65ch] text-pretty leading-relaxed">
          {t("alreadySignedIn")}
        </p>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 transition-colors hover:text-primary/80"
        >
          {t("goHome")}
        </Link>
      </div>
    );
  const labels: SignupLabels = {
    fields: {
      firstName: t("fields.firstName"),
      lastName: t("fields.lastName"),
      displayName: t("fields.displayName"),
      email: t("fields.email"),
      dateOfBirth: t("fields.dateOfBirth"),
      password: t("fields.password"),
    },
    errors: {
      required: t("errors.required"),
      tooLong: t("errors.tooLong"),
      invalid: t("errors.invalid"),
      future: t("errors.future"),
      underage: t("errors.underage"),
      stale: t("errors.stale"),
      weak: t("errors.weak"),
      emailTaken: t("errors.emailTaken"),
      passwordTooLong: t("errors.passwordTooLong"),
    },
    optional: t("optional"),
    submit: t("submit"),
    pending: t("pending"),
    check: t("check"),
    unavailable: t("unavailable"),
    afterSignup: t(uploadIntent ? "afterSignupUpload" : "afterSignup"),
    passwordHint: t("passwordHint"),
    captcha: t("captcha"),
  };
  return (
    <SignupForm
      locale={locale}
      uploadIntent={uploadIntent}
      labels={labels}
      legalRevisions={{
        termsVersion: legalDocuments.terms.currentVersion,
        privacyVersion: legalDocuments.privacy.currentVersion,
      }}
    />
  );
}

export default async function SignupPage({
  searchParams,
}: {
  searchParams: SignupQuery;
}) {
  const t = await getTranslations("Signup");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-lg flex-1 px-5 pt-10 pb-16 sm:px-8 sm:pt-14 sm:pb-20"
    >
      <h1 className="text-3xl font-semibold tracking-tight text-balance">
        {t("title")}
      </h1>
      <p className="mt-3 max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground">
        {t("required")}
      </p>
      <Suspense
        fallback={
          <div role="status" className="mt-7 space-y-5">
            <span className="sr-only">{t("loading")}</span>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-11 w-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-11 w-full" />
              </div>
            </div>
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-11 w-full" />
              </div>
            ))}
            <Skeleton className="h-11 w-full" />
          </div>
        }
      >
        <GuestForm searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
