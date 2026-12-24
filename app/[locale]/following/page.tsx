import { Suspense } from "react";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/ssr/WarningCircle";
import { getCurrentUser } from "@/auth/session";
import { redirect } from "@/i18n/navigation";
import { FollowingOverview } from "@/components/following-overview";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
export async function generateMetadata() {
  const t = await getTranslations("Following");
  return {
    title: `${t("title")} — Track Atlas`,
    robots: { index: false, follow: false },
  };
}
async function Content() {
  await connection();
  const locale = await getLocale();
  const t = await getTranslations("Following");
  let user;
  try {
    user = await getCurrentUser();
  } catch {
    return (
      <Alert variant="destructive">
        <WarningCircleIcon aria-hidden="true" />
        <AlertDescription>{t("unavailable")}</AlertDescription>
      </Alert>
    );
  }
  if (!user) return redirect({ href: "/", locale });
  return <FollowingOverview key={user.userId} />;
}
export default async function Page() {
  const t = await getTranslations("Following");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-5 py-12"
    >
      <h1 className="text-3xl font-semibold tracking-tight text-balance">
        {t("title")}
      </h1>
      <Suspense
        fallback={
          <div role="status" className="space-y-5">
            <span className="sr-only">{t("loading")}</span>
            <Skeleton className="h-5 w-3/4 max-w-md" />
            <div className="divide-y divide-border rounded-xl border border-border/60 bg-card shadow-xs">
              {Array.from({ length: 3 }, (_, index) => (
                <div
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Skeleton className="size-8 shrink-0 rounded-full" />
                    <Skeleton className="h-5 w-40" />
                  </div>
                  <Skeleton className="h-9 w-24" />
                </div>
              ))}
            </div>
          </div>
        }
      >
        <Content />
      </Suspense>
    </main>
  );
}
