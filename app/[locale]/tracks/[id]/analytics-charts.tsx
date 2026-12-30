import { cookies } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/ssr/WarningCircle";
import { getDb } from "@/db";
import { SESSION_COOKIE_NAME } from "@/auth/session";
import { getTrackSamples } from "@/tracks/service";
import { prepareTrackCharts } from "@/tracks/chart-data";
import { TrackCharts } from "@/components/track-charts";
import type { TrackChart } from "@/components/track-charts-renderer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** Independent streamed visualization: never blocks details or the download. */
export async function AnalyticsCharts({
  id,
  elevationNotice,
}: {
  id: string;
  elevationNotice: string | null;
}) {
  const t = await getTranslations("Tracks.analytics");
  const locale = await getLocale();
  let series;
  try {
    const samples = await getTrackSamples({
      db: getDb(),
      token: (await cookies()).get(SESSION_COOKIE_NAME)?.value,
      id,
    });
    series = samples
      ? prepareTrackCharts(samples.samples, samples.segmentStarts)
      : null;
  } catch {
    series = null;
  }
  if (!series)
    return (
      <Alert variant="destructive">
        <WarningCircleIcon aria-hidden="true" />
        <AlertDescription className="space-y-3 [&_p:not(:last-child)]:mb-0">
          <p className="max-w-prose text-pretty">{t("chartFailure")}</p>
          <Button
            render={<a href="" />}
            nativeButton={false}
            role="link"
            variant="outline"
            className="min-h-11 no-underline!"
          >
            {t("chartRetry")}
          </Button>
        </AlertDescription>
      </Alert>
    );

  const common = {
    distanceAxis: t("distanceAxis"),
    distanceUnit: "km",
    downsampledNotice: t("downsampled"),
    previous: t("previousSection"),
    next: t("nextSection"),
    missingValue: t("missingValue"),
    sectionUnavailable: t("sectionUnavailable"),
    helpLabel: t("help"),
    boundaryLabel: t("boundaryLabel"),
    boundaryExplanation: t("boundaryExplanation"),
  };
  const charts: TrackChart[] = [
    {
      ...common,
      key: "elevation",
      notice: elevationNotice,
      help: [
        t("rangeHint"),
        t("elevationHint"),
        t("elevationMapHint"),
        t("elevationWaypointsHint"),
        t("keyboardHint"),
      ],
      name: t("elevationChart"),
      unavailable: t("elevationChartUnavailable"),
      paginationLabel: t("elevationPagination"),
      valueAxis: t("elevationAxis"),
      unit: "m",
      color: "var(--chart-elevation)",
      ...series.elevation,
    },
    {
      ...common,
      key: "speed",
      notice: null,
      help: [t("speedHint"), t("keyboardHint")],
      name: t("speedChart"),
      unavailable: t("speedChartUnavailable"),
      paginationLabel: t("speedPagination"),
      valueAxis: t("speedAxis"),
      unit: "km/h",
      color: "var(--chart-speed)",
      ...series.speed,
    },
  ];
  return (
    <TrackCharts
      key={id}
      charts={charts}
      locale={locale}
      loading={t("loadingCharts")}
      failure={t("chartFailure")}
      retry={t("chartRetry")}
    />
  );
}
