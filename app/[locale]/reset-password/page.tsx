import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { AccountLinkState } from "@/components/account-link-state";
import { Skeleton } from "@/components/ui/skeleton";
export async function generateMetadata() {
  const t = await getTranslations("AccountEmails.ui");
  return {
    title: `${t("resetTitle")} — Track Atlas`,
    robots: { index: false, follow: false },
    referrer: "no-referrer" as const,
  };
}
export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = await getTranslations("AccountEmails.ui");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-xl flex-1 px-5 pt-10 pb-16 sm:px-8 sm:pt-14 sm:pb-20"
    >
      <Suspense
        fallback={
          <div role="status" className="space-y-5">
            <span className="sr-only">{t("loading")}</span>
            <div className="space-y-3">
              <Skeleton className="h-9 w-2/3 max-w-xs" />
              <Skeleton className="h-4 w-5/6 max-w-md" />
            </div>
            <div className="space-y-2 pt-1">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-11 w-full" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-11 w-full" />
            </div>
            <Skeleton className="h-11 w-full" />
          </div>
        }
      >
        <AccountLinkState kind="password-reset" searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
