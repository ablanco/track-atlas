import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/admin/auth";
import { getDb } from "@/db";
import { SESSION_COOKIE_NAME } from "@/auth/session";
import { Link } from "@/i18n/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminPanel } from "@/components/admin/panel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return {
    title: `${t("title")} — Track Atlas`,
    robots: { index: false, follow: false },
  };
}

async function Content() {
  await connection();
  const t = await getTranslations("Admin");
  try {
    await requireAdmin(
      getDb(),
      (await cookies()).get(SESSION_COOKIE_NAME)?.value,
    );
  } catch {
    const common = await getTranslations("AccountEmails.ui");
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-xl flex-1 px-5 pt-16 pb-24 sm:px-8"
      >
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          {t("access")}
        </h1>
        <p className="mt-3 max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground">
          {t("accessHint")}
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4 transition-colors hover:text-primary/80"
        >
          {common("home")}
        </Link>
      </main>
    );
  }
  return <AdminPanel />;
}

export default async function Page() {
  const t = await getTranslations("Admin");
  return (
    // Keep overlays' outside-element markers on the hydrated shell, not streamed content.
    <div>
      <Suspense
        fallback={
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8"
          >
            <div role="status" aria-live="polite" className="space-y-6">
              <span className="sr-only">{t("loading")}</span>
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-48" />
                <Skeleton className="h-4 w-80 max-w-full" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <Skeleton className="h-28 rounded-xl" />
                <Skeleton className="h-28 rounded-xl" />
                <Skeleton className="h-28 rounded-xl" />
              </div>
            </div>
          </main>
        }
      >
        <Content />
      </Suspense>
    </div>
  );
}
