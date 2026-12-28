import { TrackWeather } from "@/components/track-weather";
import { unstable_rethrow } from "next/navigation";
import { readPublicTrack, TrackStructuredData } from "@/seo/track";
import { publicMetadata, excerpt } from "@/seo/metadata";
import { appOrigin, noIndex } from "@/seo/config";
import { trackPreview } from "@/tracks/public";
import { TrackComments } from "@/components/track-comments";
import { randomUUID } from "node:crypto";
import {
  TrackVoting,
  TrackVotingProvider,
  TrackPopularity,
} from "@/components/track-voting";
import { getTrackVotes } from "@/tracks/votes";
import { FollowControl } from "@/components/follow-control";
import { BookmarkPicker } from "@/components/bookmark-picker";
import { cache, Suspense, type ReactNode } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { PencilLineIcon } from "@phosphor-icons/react/dist/ssr/PencilLine";
import { DownloadSimpleIcon } from "@phosphor-icons/react/dist/ssr/DownloadSimple";
import { getDb } from "@/db";
import { getCurrentUser, SESSION_COOKIE_NAME } from "@/auth/session";
import { getTrack } from "@/tracks/service";
import { AnalyticsCharts } from "./analytics-charts";
import { ChartsSkeleton } from "@/components/track-charts";
import { TrackHighlightProvider } from "@/components/track-highlight-context";
import { TrackMap } from "@/components/track-map";
import {
  formatTrackDistance,
  formatTrackElevation,
  formatRecordedDuration,
} from "@/tracks/format";
import { Link } from "@/i18n/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AuthControl } from "@/components/auth-control";
import { getAuthLabels } from "@/components/auth-labels";
import {
  TrackEditor,
  TrackShare,
  TrackEditControls,
  TrackEditField,
  TrackActivity,
  TrackTagsSection,
  TrackPhotosSection,
} from "./track-editor";

function WeatherSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="space-y-4 rounded-xl border border-border/60 bg-card p-5 shadow-xs"
    >
      <span className="sr-only">{label}</span>
      <Skeleton className="h-6 w-48" aria-hidden="true" />
      <div
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-hidden="true"
      >
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className="h-24 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

function TrackDetailsSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="space-y-8">
      <span className="sr-only">{label}</span>
      <div className="space-y-3" aria-hidden="true">
        <Skeleton className="h-5 w-32" />
        <div className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-lg" />
          <Skeleton className="h-9 w-72 max-w-full" />
        </div>
      </div>
      <div
        className="grid grid-cols-2 gap-5 rounded-xl border border-border/60 bg-card p-5 shadow-xs sm:grid-cols-3 lg:grid-cols-6"
        aria-hidden="true"
      >
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div key={index} className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-6 w-24" />
          </div>
        ))}
      </div>
      <Skeleton
        className="h-[24rem] w-full rounded-xl sm:h-[28rem] lg:h-[32rem]"
        aria-hidden="true"
      />
    </div>
  );
}

// React memoization shares the same request-specific result (including failures)
// between metadata and content, without caching sessions across requests.
const readTrackDetails = cache(async (id: string) => {
  await connection();
  const user = await getCurrentUser();
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const track = await getTrack({ db: getDb(), token, id });
  const votes = track ? await getTrackVotes({ db: getDb(), token, id }) : null;
  return { user, track, votes };
});

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { id, locale } = await params;
  const t = await getTranslations("Tracks");
  try {
    const track = await readPublicTrack(id);
    const details = track ? await readTrackDetails(id) : null;
    if (track && details?.track && details.votes)
      return publicMetadata({
        locale,
        path: `/tracks/${track.id}`,
        title: `${track.name} — Track Atlas`,
        description: excerpt(track.description),
        image: trackPreview(track),
        duplicate: Object.keys(await searchParams).length > 0,
      });
  } catch (error) {
    unstable_rethrow(error); /* Fail closed on application errors. */
  }
  return { title: `${t("detailsTitle")} — Track Atlas`, robots: noIndex };
}
async function TrackDetails({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const t = await getTranslations("Tracks");
  const nav = await getTranslations("Navigation");
  const locale = await getLocale();
  let track;
  let user;
  let votes;
  try {
    ({ user, track, votes } = await readTrackDetails(id));
  } catch (error) {
    unstable_rethrow(error);
    return (
      <Alert variant="destructive">
        <AlertDescription>{t("detailsUnavailable")}</AlertDescription>
      </Alert>
    );
  }
  if (!track || !votes) notFound();
  const descriptionHeading = `track-${track.id}-${locale}-description`;
  const metadataHeading = `track-${track.id}-${locale}-metadata`;
  const elevation = (value: number | null) =>
    value === null
      ? t("analytics.unavailable")
      : formatTrackElevation(value, locale);
  const partialElevation =
    track.elevationSampleCount > 0 &&
    track.elevationSampleCount < track.pointCount;
  const elevationNotice =
    track.elevationSampleCount === 0
      ? t("analytics.noElevation")
      : partialElevation
        ? t("analytics.partialElevation", {
            count: track.elevationSampleCount,
            total: track.pointCount,
          })
        : null;
  const range =
    track.minElevationMeters === null || track.maxElevationMeters === null
      ? null
      : track.maxElevationMeters - track.minElevationMeters;
  const stats: [string, ReactNode][] = [
    [t("votes.popularity"), <TrackPopularity key="popularity" />],
    [t("length"), formatTrackDistance(track.distanceMeters, locale)],
    [t("difficulty"), `${track.difficulty} / 5`],
    [t("analytics.range"), elevation(range)],
    [t("analytics.ascent"), elevation(track.ascentMeters)],
    [t("analytics.descent"), elevation(track.descentMeters)],
  ];
  const entries = [
    [t("activity"), t(`activities.${track.activity}`)],
    [t("visibility"), t(track.visibility)],
    [
      t("uploaded"),
      new Intl.DateTimeFormat(locale, {
        dateStyle: "long",
        timeZone: "UTC",
      }).format(track.createdAt),
    ],
    [t("segments"), new Intl.NumberFormat(locale).format(track.segmentCount)],
    [t("points"), new Intl.NumberFormat(locale).format(track.pointCount)],
    [t("analytics.minimum"), elevation(track.minElevationMeters)],
    [t("analytics.maximum"), elevation(track.maxElevationMeters)],
    [
      t("analytics.duration"),
      track.durationSeconds === null
        ? t("analytics.unavailable")
        : formatRecordedDuration(track.durationSeconds, locale),
    ],
  ];
  return (
    <TrackEditor
      key={`${track.id}:${user?.userId ?? "guest"}`}
      id={track.id}
      canEdit={track.canEdit}
      initialPhotos={track.photos}
      initial={{
        name: track.name,
        description: track.description,
        activity: track.activity,
        difficulty: track.difficulty,
        tags: track.tags,
        visibility: track.visibility,
      }}
      collectionHref={user ? `/users/${user.userId}/tracks` : "/tracks"}
    >
      <TrackVotingProvider key={randomUUID()} id={track.id} initial={votes}>
        <article className="min-w-0 space-y-8">
          <TrackStructuredData id={id} locale={locale} />
          <div className="space-y-3">
            <Link
              href="/tracks"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors duration-200 ease-out hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeftIcon size={16} aria-hidden="true" focusable="false" />
              {nav("explore")}
            </Link>
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
                <TrackActivity />
                <h1 className="min-w-0 break-words text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                  <TrackEditField field="name" />
                </h1>
              </div>
            </header>
          </div>
          <section
            aria-label={t("analytics.title")}
            className="min-w-0 space-y-8"
          >
            <dl
              aria-label={t("mainStats")}
              className="grid grid-cols-2 gap-5 rounded-xl border border-border/60 bg-card p-5 shadow-xs sm:grid-cols-3 lg:grid-cols-6"
            >
              {stats.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-sm font-medium text-muted-foreground">
                    {label}
                  </dt>
                  <dd className="mt-1 break-words text-lg font-semibold tabular-nums">
                    {label === t("difficulty") ? (
                      <TrackEditField field="difficulty" />
                    ) : (
                      value
                    )}
                    {partialElevation && label === t("analytics.range") && (
                      <span className="mt-1 block text-sm font-normal text-muted-foreground">
                        {t("analytics.partialData")}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <TrackHighlightProvider key={track.id}>
              <TrackMap id={track.id}>
                <aside
                  aria-label={t("tools")}
                  className="min-w-0 space-y-3 rounded-xl border border-border/60 bg-card p-4 shadow-xs [&_button]:h-auto [&_button]:min-h-11 [&_button]:max-w-full [&_button]:py-2 [&_button]:whitespace-normal [&_button[aria-haspopup=dialog]]:w-full [&_a[download]]:max-w-full [&_a[download]]:whitespace-normal"
                >
                  <h2 className="text-lg font-semibold tracking-tight text-balance">
                    {t("tools")}
                  </h2>
                  <TrackEditControls />
                  {user ? (
                    <Button
                      render={
                        <a href={`/api/tracks/${track.id}/download`} download />
                      }
                      nativeButton={false}
                      role="link"
                      className="min-h-11 w-full justify-start text-left"
                    >
                      <DownloadSimpleIcon aria-hidden="true" />
                      {t("download")}
                    </Button>
                  ) : (
                    <AuthControl
                      status="guest"
                      userName=""
                      locale={locale}
                      labels={{
                        ...(await getAuthLabels()),
                        login: t("loginToDownload"),
                      }}
                    />
                  )}
                  {user ? (
                    <Button
                      render={
                        <a
                          href={`/api/tracks/${track.id}/gpx-studio?locale=${locale}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        />
                      }
                      nativeButton={false}
                      role="link"
                      variant="outline"
                      className="h-auto min-h-11 w-full justify-start whitespace-normal py-2 text-left"
                    >
                      <PencilLineIcon aria-hidden="true" />
                      {t("gpxStudio")}
                    </Button>
                  ) : (
                    <AuthControl
                      status="guest"
                      userName=""
                      locale={locale}
                      labels={{
                        ...(await getAuthLabels()),
                        login: t("loginToGpxStudio"),
                      }}
                    />
                  )}
                  <TrackShare
                    url={`${appOrigin()}/${locale}/tracks/${track.id}`}
                  />
                  <TrackVoting />
                  <BookmarkPicker
                    key={randomUUID()}
                    trackId={track.id}
                    size="toolbox"
                    loadInitial={!!user}
                    authLabels={await getAuthLabels()}
                  />
                </aside>
              </TrackMap>
              <TrackPhotosSection />
              {/* Keep login-modal isolation markers off deferred chart roots. */}
              <div className="min-w-0">
                <Suspense
                  fallback={
                    <ChartsSkeleton label={t("analytics.loadingCharts")} />
                  }
                >
                  <AnalyticsCharts id={id} elevationNotice={elevationNotice} />
                </Suspense>
              </div>
            </TrackHighlightProvider>
          </section>
          {/* Keep modal isolation markers off deferred weather roots. */}
          <div className="min-w-0">
            <Suspense
              fallback={<WeatherSkeleton label={t("weather.loading")} />}
            >
              <TrackWeather id={id} />
            </Suspense>
          </div>
          <section aria-labelledby={descriptionHeading} className="space-y-3">
            <h2
              id={descriptionHeading}
              className="text-xl font-semibold tracking-tight text-balance"
            >
              {t("description")}
            </h2>
            <div className="max-w-[65ch] break-words whitespace-pre-wrap leading-relaxed text-pretty">
              <TrackEditField field="description" />
            </div>
          </section>
          <TrackTagsSection />
          <section
            aria-labelledby={metadataHeading}
            className="space-y-5 border-t pt-6"
          >
            <h2
              id={metadataHeading}
              className="text-xl font-semibold tracking-tight text-balance"
            >
              {t("metadata")}
            </h2>
            <section
              aria-label={t("owner")}
              className="flex items-center gap-5"
            >
              <Avatar
                className="size-32 shrink-0 rounded-xl"
                aria-hidden="true"
              >
                <AvatarImage
                  src={`/api/tracks/${track.id}/avatar`}
                  alt=""
                  width={128}
                  height={128}
                />
                <AvatarFallback className="text-3xl">
                  {track.ownerName
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((part) => Array.from(part)[0])
                    .join("")
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-muted-foreground">
                  {t("owner")}
                </h3>
                {user?.userId !== track.ownerId ? (
                  <FollowControl
                    key={`${track.ownerId}:${user?.userId ?? "guest"}`}
                    uploaderId={track.ownerId}
                    uploaderName={track.ownerName}
                    labels={await getAuthLabels()}
                  />
                ) : (
                  <p className="text-2xl break-words font-medium">
                    {track.ownerName}
                  </p>
                )}
              </div>
            </section>
            <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {entries.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-sm font-medium text-muted-foreground">
                    {label}
                  </dt>
                  <dd className="mt-1 break-words font-medium tabular-nums">
                    {label === t("activity") ? (
                      <TrackEditField field="activity" />
                    ) : label === t("visibility") ? (
                      <TrackEditField field="visibility" />
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <details className="max-w-prose text-sm text-muted-foreground">
              <summary className="min-h-11 cursor-pointer rounded-md py-3 underline underline-offset-4 transition-colors duration-200 ease-out hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                {t("metadataHelp")}
              </summary>
              <div className="space-y-2 pb-3 text-pretty">
                <p>{t("difficultyHint")}</p>
                <p>{t("analytics.durationHint")}</p>
                <p>
                  {t(
                    track.visibility === "public"
                      ? "publicHint"
                      : "privateHint",
                  )}
                </p>
              </div>
            </details>
          </section>
          <TrackComments
            key={randomUUID()}
            id={track.id}
            authLabels={await getAuthLabels()}
          />
          <Link
            href="/tracks/upload"
            className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground underline underline-offset-4 transition-colors duration-200 ease-out hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t("back")}
          </Link>
        </article>
      </TrackVotingProvider>
    </TrackEditor>
  );
}
export default async function DetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await getTranslations("Tracks");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-6xl flex-1 px-5 pt-8 pb-16 sm:px-8 sm:pt-12 sm:pb-20"
    >
      <Suspense fallback={<TrackDetailsSkeleton label={t("loading")} />}>
        <TrackDetails params={params} />
      </Suspense>
    </main>
  );
}
