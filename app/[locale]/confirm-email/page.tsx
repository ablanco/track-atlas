import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { AccountLinkState } from "@/components/account-link-state";
import { Skeleton } from "@/components/ui/skeleton";
export async function generateMetadata() {
  const t = await getTranslations("AccountEmails.ui");
  return {
    title: `${t("confirmTitle")} — Track Atlas`,
    robots: { index: false, follow: false },
    referrer: "no-referrer" as const,
  };
}
export default async function ConfirmEmailPage({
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
          <div role="status" className="space-y-4">
            <span className="sr-only">{t("loading")}</span>
            <Skeleton className="h-9 w-3/4 max-w-sm" />
            <Skeleton className="h-14 w-full rounded-lg" />
            <Skeleton className="mt-2 h-5 w-36" />
          </div>
        }
      >
        <AccountLinkState
          kind="email-confirmation"
          searchParams={searchParams}
        />
      </Suspense>
    </main>
  );
}
