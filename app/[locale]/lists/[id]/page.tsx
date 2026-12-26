import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/ssr/WarningCircle";
import { getCurrentUser, SESSION_COOKIE_NAME } from "@/auth/session";
import { getDb } from "@/db";
import { Link } from "@/i18n/navigation";
import { getTrackList } from "@/tracks/lists";
import { trackIdPattern } from "@/tracks/validation";
import { getAuthLabels } from "@/components/auth-labels";
import { ExploreShellSkeleton } from "@/components/explore-page";
import { TrackExplorer } from "@/components/track-explorer";
import { ListSessionPrompt } from "@/components/list-session-prompt";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";

export async function generateMetadata() {
  const t = await getTranslations("Lists");
  return {
    title: `${t("title")} — Track Atlas`,
    robots: { index: false, follow: false },
  };
}
async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const labels = await getAuthLabels();
  const t = await getTranslations("Lists");
  const { id } = await params;
  const prompt = (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-5 pt-12 pb-[max(3rem,var(--explorer-footer-clearance))]"
    >
      <ListSessionPrompt labels={labels} />
    </main>
  );
  let user;
  let list;
  try {
    user = await getCurrentUser();
    if (user && trackIdPattern.test(id))
      list = await getTrackList({
        db: getDb(),
        token: (await cookies()).get(SESSION_COOKIE_NAME)?.value,
        id,
      });
  } catch (cause) {
    if (
      typeof cause === "object" &&
      cause !== null &&
      "code" in cause &&
      cause.code === "unauthorized"
    )
      return prompt;
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-5 pt-12 pb-[max(3rem,var(--explorer-footer-clearance))]"
      >
        <Alert variant="destructive">
          <WarningCircleIcon aria-hidden="true" />
          <AlertDescription>{t("errors.unavailable")}</AlertDescription>
        </Alert>
        <Link
          href="/lists"
          prefetch={false}
          className={buttonVariants({
            variant: "outline",
            className: "max-sm:min-h-11",
          })}
        >
          <ArrowLeftIcon aria-hidden="true" />
          {t("title")}
        </Link>
      </main>
    );
  }
  if (!user) return prompt;
  if (!list) notFound();
  return (
    <TrackExplorer
      key={`${id}:${user.userId}:${randomUUID()}`}
      listId={id}
      authLabels={labels}
    />
  );
}
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await getTranslations("Lists");
  return (
    <>
      <span hidden data-explorer-page />
      <Suspense fallback={<ExploreShellSkeleton label={t("loading")} />}>
        <Content params={params} />
      </Suspense>
    </>
  );
}
