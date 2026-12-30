"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  usePlotArea,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { useTranslations } from "next-intl";
import { CaretLeftIcon } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRightIcon } from "@phosphor-icons/react/dist/csr/CaretRight";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationButton,
  PaginationEllipsis,
} from "@/components/ui/pagination";
import {
  getChartSection,
  resolveActiveChartPoint,
  resolveHighlightedSampleIndex,
  type ChartPoint,
  type ChartBoundary,
} from "@/tracks/chart-data";
import {
  clusterChartWaypoints,
  filterChartWaypointsForSection,
} from "@/tracks/chart-waypoints";
import {
  createElevationHighlightCoordinator,
  ElevationChartWaypoints,
  type ElevationHighlightCoordinator,
} from "./elevation-chart-waypoints";
import {
  useTrackChartWaypoints,
  useTrackHighlightStore,
} from "./track-highlight-context";

export type TrackChart = {
  key: "elevation" | "speed";
  name: string;
  unavailable: string;
  sectionUnavailable: string;
  missingValue: string;
  distanceAxis: string;
  distanceUnit: string;
  valueAxis: string;
  unit: string;
  color: string;
  points: ChartPoint[];
  boundaries: ChartBoundary[];
  boundaryLabel: string;
  boundaryExplanation: string;
  downsampled: boolean;
  downsampledNotice: string;
  previous: string;
  next: string;
  paginationLabel: string;
  notice: string | null;
  helpLabel: string;
  help: string[];
};

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

function PlotAreaObserver({
  onChange,
}: {
  onChange: (next: { x: number; width: number } | null) => void;
}) {
  const plotArea = usePlotArea();
  const x = plotArea?.x ?? null;
  const width = plotArea?.width ?? null;

  useEffect(() => {
    if (
      typeof x === "number" &&
      Number.isFinite(x) &&
      typeof width === "number" &&
      Number.isFinite(width) &&
      width > 0
    ) {
      onChange({ x, width });
    } else {
      onChange(null);
    }
  }, [x, width, onChange]);

  return null;
}

function TrackChartTooltip({
  chart,
  points,
  isElevation,
  highlightCoordinator,
  number,
  fullNumber,
  active,
  activeIndex,
  payload,
  ...rest
}: ComponentProps<typeof ChartTooltipContent> & {
  chart: TrackChart;
  points: readonly ChartPoint[];
  isElevation: boolean;
  highlightCoordinator: ElevationHighlightCoordinator | null;
  number: Intl.NumberFormat;
  fullNumber: Intl.NumberFormat;
  activeIndex?: string | number | null;
}) {
  const store = useTrackHighlightStore();
  const activePoint = resolveActiveChartPoint(
    points,
    active,
    activeIndex,
    payload,
  );
  const sampleIndex = isElevation
    ? resolveHighlightedSampleIndex(activePoint)
    : null;

  useEffect(() => {
    if (!isElevation) return;
    if (highlightCoordinator) {
      highlightCoordinator.setCurveSample(sampleIndex);
    } else {
      store?.setActiveSampleIndex(sampleIndex);
    }
  }, [highlightCoordinator, store, isElevation, sampleIndex]);

  useEffect(() => {
    if (!isElevation || !active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (highlightCoordinator) {
        highlightCoordinator.clearCurveSample();
      } else {
        store?.setActiveSampleIndex(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [highlightCoordinator, store, isElevation, active]);

  useEffect(() => {
    if (!isElevation) return;
    return () => {
      if (highlightCoordinator) {
        highlightCoordinator.clearCurveSample();
      } else {
        store?.setActiveSampleIndex(null);
      }
    };
  }, [highlightCoordinator, store, isElevation]);

  const resolvedPayload =
    activePoint && payload?.length
      ? payload.map((item, index) =>
          index === 0
            ? {
                ...item,
                value: activePoint.value as typeof item.value,
                payload: activePoint,
              }
            : item,
        )
      : payload;

  return (
    <ChartTooltipContent
      {...rest}
      active={active}
      payload={resolvedPayload}
      role="status"
      aria-live="polite"
      className="tabular-nums"
      labelFormatter={(_, items) =>
        `${chart.distanceAxis}: ${fullNumber.format(Number(items[0]?.payload.distanceMeters) / 1000)} ${chart.distanceUnit}`
      }
      formatter={(value, _name, item) =>
        item.payload?.boundarySegment ? (
          <span>
            {chart.boundaryLabel} {number.format(item.payload.boundarySegment)}
          </span>
        ) : (
          <span>
            {chart.valueAxis}:{" "}
            {value === null ? chart.missingValue : number.format(Number(value))}{" "}
            {chart.unit}
          </span>
        )
      }
    />
  );
}

function Chart({ chart, locale }: { chart: TrackChart; locale: string }) {
  const t = useTranslations("Tracks.analytics");
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const headingId = useId();
  const [section, setSection] = useState(0);
  const [plotArea, setPlotArea] = useState<{ x: number; width: number } | null>(
    null,
  );
  const [activeWaypointClusterId, setActiveWaypointClusterId] = useState<
    string | null
  >(null);
  const isElevation = chart.key === "elevation";
  const highlightStore = useTrackHighlightStore();
  const chartWaypoints = useTrackChartWaypoints();

  const highlightCoordinator = useMemo(
    () =>
      isElevation && highlightStore
        ? createElevationHighlightCoordinator((next) =>
            highlightStore.setActiveSampleIndex(next),
          )
        : null,
    [highlightStore, isElevation],
  );

  const handlePlotAreaChange = useCallback(
    (next: { x: number; width: number } | null) => {
      setPlotArea((current) => {
        if (current === null && next === null) return current;
        if (
          current !== null &&
          next !== null &&
          current.x === next.x &&
          current.width === next.width
        ) {
          return current;
        }
        return next;
      });
    },
    [],
  );

  const handleWaypointHighlightChange = useCallback(
    (sampleIndex: number | null) => {
      highlightCoordinator?.setWaypointSample(sampleIndex);
    },
    [highlightCoordinator],
  );

  const {
    points,
    boundaries,
    count: sections,
  } = useMemo(() => getChartSection(chart, section), [chart, section]);
  const available = points.some((point) => point.value !== null);
  const recordingAvailable = chart.points.some((point) => point.value !== null);

  const minDistanceMeters = points[0]?.distanceMeters ?? Number.NaN;
  const maxDistanceMeters = points.at(-1)?.distanceMeters ?? Number.NaN;

  const sectionWaypoints = useMemo(
    () =>
      isElevation && available && points.length > 0
        ? filterChartWaypointsForSection(
            chartWaypoints,
            minDistanceMeters,
            maxDistanceMeters,
          )
        : [],
    [
      isElevation,
      available,
      points,
      chartWaypoints,
      minDistanceMeters,
      maxDistanceMeters,
    ],
  );

  const clusters = useMemo(
    () =>
      isElevation &&
      available &&
      plotArea &&
      plotArea.width > 0 &&
      sectionWaypoints.length > 0
        ? clusterChartWaypoints(sectionWaypoints, {
            minDistanceMeters,
            maxDistanceMeters,
            plotWidthPx: plotArea.width,
          })
        : [],
    [
      isElevation,
      available,
      plotArea,
      sectionWaypoints,
      minDistanceMeters,
      maxDistanceMeters,
    ],
  );

  const hasSectionWaypoints = isElevation && sectionWaypoints.length > 0;

  useEffect(() => {
    if (!isElevation) return;
    highlightCoordinator?.clearAll();
    return () => {
      highlightCoordinator?.clearAll();
    };
  }, [highlightCoordinator, isElevation, section, available]);

  const selectSection = (next: number | ((current: number) => number)) => {
    if (isElevation) {
      highlightCoordinator?.clearAll();
      setActiveWaypointClusterId(null);
    }
    setSection(next);
  };
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const fullNumber = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 3,
  });
  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2
          id={headingId}
          className="text-xl font-semibold tracking-tight text-balance"
        >
          {chart.name}
        </h2>
        <details className="max-w-prose text-sm text-muted-foreground">
          <summary className="min-h-11 cursor-pointer rounded-md py-3 underline underline-offset-4 transition-colors duration-200 ease-out hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            {chart.helpLabel}
          </summary>
          <div className="space-y-2 pb-3 text-pretty">
            {chart.help.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </details>
      </div>
      {chart.notice && (
        <p className="max-w-prose text-sm text-pretty text-muted-foreground">
          {chart.notice}
        </p>
      )}
      {!available ? (
        <p className="max-w-prose text-sm text-pretty text-muted-foreground">
          {recordingAvailable ? chart.sectionUnavailable : chart.unavailable}
        </p>
      ) : (
        <div className="min-w-0">
          {isElevation && plotArea && clusters.length > 0 && (
            <ElevationChartWaypoints
              key={section}
              clusters={clusters}
              plotArea={plotArea}
              locale={locale}
              onHighlightSampleChange={handleWaypointHighlightChange}
              onActiveClusterChange={setActiveWaypointClusterId}
            />
          )}
          <ChartContainer
            role="group"
            aria-label={`${chart.name}. ${chart.distanceAxis} (${chart.distanceUnit}); ${chart.valueAxis} (${chart.unit}).`}
            config={{ value: { label: chart.valueAxis, color: chart.color } }}
            className="aspect-auto h-72 w-full min-w-0 [&_.recharts-cartesian-axis-tick_text]:tabular-nums [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-offset-2 [&_.recharts-surface:focus-visible]:outline-ring"
          >
            <LineChart
              data={points}
              accessibilityLayer={ready}
              margin={{
                top: 8,
                right: hasSectionWaypoints ? 24 : 16,
                bottom: 24,
                left: 8,
              }}
            >
              {isElevation && (
                <PlotAreaObserver onChange={handlePlotAreaChange} />
              )}
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="distanceMeters"
                type="number"
                domain={["dataMin", "dataMax"]}
                tickFormatter={(value: number) => number.format(value / 1000)}
                tickLine={false}
                axisLine={false}
                minTickGap={20}
                label={{
                  value: `${chart.distanceAxis} (${chart.distanceUnit})`,
                  position: "insideBottom",
                  offset: -20,
                  fill: "var(--muted-foreground)",
                }}
              />
              <YAxis
                type="number"
                width={64}
                tickFormatter={(value: number) => number.format(value)}
                tickLine={false}
                axisLine={false}
                label={{
                  value: `${chart.valueAxis} (${chart.unit})`,
                  angle: -90,
                  position: "insideLeft",
                  fill: "var(--muted-foreground)",
                }}
              />
              <ChartTooltip
                filterNull={false}
                content={
                  <TrackChartTooltip
                    key={section}
                    chart={chart}
                    points={points}
                    isElevation={isElevation}
                    highlightCoordinator={highlightCoordinator}
                    number={number}
                    fullNumber={fullNumber}
                  />
                }
              />
              {isElevation &&
                clusters.map((cluster) => {
                  const isActive = activeWaypointClusterId === cluster.id;
                  return (
                    <ReferenceLine
                      key={`waypoint-${cluster.id}`}
                      x={cluster.distanceMeters}
                      stroke="var(--primary)"
                      strokeOpacity={isActive ? 0.85 : 0.28}
                      strokeWidth={isActive ? 1.5 : 1}
                      className={
                        isActive
                          ? "elevation-waypoint-guide elevation-waypoint-guide-active"
                          : "elevation-waypoint-guide"
                      }
                    />
                  );
                })}
              {boundaries.map((boundary) => (
                <ReferenceLine
                  key={boundary.segment}
                  x={boundary.distanceMeters}
                  stroke="var(--muted-foreground)"
                  strokeDasharray="4 4"
                  label={{
                    value: String(boundary.segment),
                    position: "insideTopRight",
                    fill: "var(--foreground)",
                  }}
                />
              ))}
              <Line
                type="linear"
                dataKey="value"
                stroke="var(--color-value)"
                strokeWidth={2}
                dot={({ cx, cy, index }) => {
                  if (
                    index === undefined ||
                    points[index]?.value === null ||
                    (points.length > 100 &&
                      points[index - 1]?.value != null &&
                      points[index + 1]?.value != null)
                  )
                    return null;
                  return (
                    <circle cx={cx} cy={cy} r={2} fill="var(--color-value)" />
                  );
                }}
                activeDot={{ r: 4 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ChartContainer>
        </div>
      )}
      {boundaries.length > 0 && (
        <div className="max-w-prose text-sm text-pretty text-muted-foreground">
          <p>{chart.boundaryExplanation}</p>
          <ul
            className={
              available ? "sr-only" : "list-inside list-disc tabular-nums"
            }
          >
            {boundaries.map((boundary) => (
              <li key={boundary.segment}>
                {chart.boundaryLabel} {number.format(boundary.segment)}:{" "}
                {fullNumber.format(boundary.distanceMeters / 1000)}{" "}
                {chart.distanceUnit}.
              </li>
            ))}
          </ul>
        </div>
      )}
      {sections > 1 && (
        <Pagination aria-label={chart.paginationLabel}>
          <PaginationContent className="flex-wrap justify-center gap-0 sm:gap-1">
            <PaginationItem>
              <PaginationButton
                className="size-11"
                aria-label={chart.previous}
                disabled={!ready || section === 0}
                onClick={() =>
                  selectSection((current) => Math.max(0, current - 1))
                }
              >
                <CaretLeftIcon aria-hidden="true" />
              </PaginationButton>
            </PaginationItem>
            {Array.from(
              new Set([0, section - 1, section, section + 1, sections - 1]),
            )
              .filter((page) => page >= 0 && page < sections)
              .sort((a, b) => a - b)
              .map((page, index, pages) => (
                <PaginationItem key={page} className="flex items-center">
                  {index > 0 && page - pages[index - 1] > 1 && (
                    <PaginationEllipsis className="w-4 sm:w-9" />
                  )}
                  <PaginationButton
                    className="size-11 tabular-nums"
                    isActive={page === section}
                    aria-label={t("goToSection", { page: page + 1 })}
                    disabled={!ready}
                    onClick={() => selectSection(page)}
                  >
                    {number.format(page + 1)}
                  </PaginationButton>
                </PaginationItem>
              ))}
            <PaginationItem>
              <PaginationButton
                className="size-11"
                aria-label={chart.next}
                disabled={!ready || section + 1 === sections}
                onClick={() =>
                  selectSection((current) =>
                    Math.min(sections - 1, current + 1),
                  )
                }
              >
                <CaretRightIcon aria-hidden="true" />
              </PaginationButton>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
      {chart.downsampled && (
        <p className="max-w-prose text-sm text-pretty text-muted-foreground">
          {chart.downsampledNotice}
        </p>
      )}
    </section>
  );
}

export function TrackChartsRenderer({
  charts,
  locale,
}: {
  charts: TrackChart[];
  locale: string;
}) {
  return (
    <div className="min-w-0 space-y-8">
      {charts.map((chart) => (
        <Chart key={chart.key} chart={chart} locale={locale} />
      ))}
    </div>
  );
}
