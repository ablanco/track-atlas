import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { connection } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/auth/session";
import { getAuthLabels } from "@/components/auth-labels";
import { AuthControl } from "@/components/auth-control";
import { ListsOverview } from "@/components/lists-overview";
import { ListSessionPrompt } from "@/components/list-session-prompt";
import { Skeleton } from "@/components/ui/skeleton";
export async function generateMetadata() {
  const t = await getTranslations("Lists");
  return {
    title: `${t("title")} — Track Atlas`,
    robots: { index: false, follow: false },
  };
}
async function Content() {
  await connection();
  const labels = await getAuthLabels();
  let user;
  try {
    user = await getCurrentUser();
  } catch {
    return (
      <AuthControl
        status="unavailable"
        userName=""
        locale={await getLocale()}
        labels={labels}
      />
    );
  }
  return user ? (
    <ListsOverview key={`${user.userId}:${randomUUID()}`} labels={labels} />
  ) : (
    <ListSessionPrompt labels={labels} />
  );
}
export default async function Page() {
  const t = await getTranslations("Lists");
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
          <div role="status" className="space-y-6">
            <span className="sr-only">{t("loading")}</span>
            <div className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <div className="flex gap-2">
                <Skeleton className="h-9 flex-1 max-sm:h-11" />
                <Skeleton className="h-9 w-28 max-sm:h-11" />
              </div>
            </div>
            <div className="divide-y divide-border rounded-xl border border-border/60 bg-card shadow-xs">
              {Array.from({ length: 3 }, (_, index) => (
                <div
                  key={index}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-5 w-44" />
                    <Skeleton className="h-4 w-24" />
                  </div>
                  <div className="flex gap-2">
                    <Skeleton className="h-8 w-16" />
                    <Skeleton className="h-8 w-16" />
                  </div>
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
