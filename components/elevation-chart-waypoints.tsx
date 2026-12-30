"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslations } from "next-intl";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { cn } from "cn";
import type { ChartWaypointCluster } from "@/tracks/chart-waypoints";
import { formatTrackDistance, formatTrackElevation } from "@/tracks/format";
import { Button } from "./ui/button";
import { WaypointIcon } from "./waypoint-icon";
import { useTrackHighlightStore } from "./track-highlight-context";

export const WAYPOINT_POPUP_PAGE_SIZE = 50;

export type ElevationHighlightCoordinator = {
  setCurveSample: (sampleIndex: number | null) => void;
  setWaypointSample: (sampleIndex: number | null) => void;
  clearCurveSample: () => void;
  clearAll: () => void;
};

/**
 * Coordinates elevation curve hover and waypoint highlight updates without
 * re-rendering the chart on curve hover or dropping handoff between sources.
 */
export function createElevationHighlightCoordinator(
  setActiveSampleIndex: (sampleIndex: number | null) => void,
): ElevationHighlightCoordinator {
  let curveSample: number | null = null;
  let waypointSample: number | null = null;

  return {
    setCurveSample(sampleIndex) {
      curveSample = sampleIndex;
      if (waypointSample === null) {
        setActiveSampleIndex(curveSample);
      }
    },
    setWaypointSample(sampleIndex) {
      waypointSample = sampleIndex;
      setActiveSampleIndex(
        waypointSample !== null ? waypointSample : curveSample,
      );
    },
    clearCurveSample() {
      curveSample = null;
      if (waypointSample === null) {
        setActiveSampleIndex(null);
      }
    },
    clearAll() {
      curveSample = null;
      waypointSample = null;
      setActiveSampleIndex(null);
    },
  };
}

export function ElevationChartWaypoints({
  clusters,
  plotArea,
  locale,
  onHighlightSampleChange,
  onActiveClusterChange,
}: {
  clusters: readonly ChartWaypointCluster[];
  plotArea: { x: number; width: number };
  locale: string;
  onHighlightSampleChange?: (sampleIndex: number | null) => void;
  onActiveClusterChange?: (clusterId: string | null) => void;
}) {
  const tAnalytics = useTranslations("Tracks.analytics");
  const tMap = useTranslations("Tracks.map");
  const highlightStore = useTrackHighlightStore();
  const headingId = useId();

  const [pinnedClusterId, setPinnedClusterId] = useState<string | null>(null);
  const [previewClusterId, setPreviewClusterId] = useState<string | null>(null);
  const [activeMemberSampleIndex, setActiveMemberSampleIndex] = useState<
    number | null
  >(null);
  const [popupPage, setPopupPage] = useState(0);

  const triggerRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const itemRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const suppressNextFocusClusterIdRef = useRef<string | null>(null);
  const lastPointerTypeRef = useRef<string | null>(null);

  const resolvedPinnedCluster = pinnedClusterId
    ? (clusters.find((cluster) => cluster.id === pinnedClusterId) ?? null)
    : null;
  const resolvedPreviewCluster = previewClusterId
    ? (clusters.find((cluster) => cluster.id === previewClusterId) ?? null)
    : null;
  const activeCluster = resolvedPinnedCluster ?? resolvedPreviewCluster;
  const isPinned = resolvedPinnedCluster !== null;
  const activeClusterId = activeCluster?.id ?? null;

  const resolvedMemberSampleIndex =
    activeCluster &&
    activeMemberSampleIndex !== null &&
    activeCluster.waypoints.some(
      (waypoint) => waypoint.sampleIndex === activeMemberSampleIndex,
    )
      ? activeMemberSampleIndex
      : null;

  const activeSampleIndex = activeCluster
    ? (resolvedMemberSampleIndex ?? activeCluster.sampleIndex)
    : null;

  const dismissCluster = useCallback(
    (clusterId: string, { restoreFocus }: { restoreFocus: boolean }) => {
      setPinnedClusterId(null);
      setPreviewClusterId(null);
      setActiveMemberSampleIndex(null);
      setPopupPage(0);
      if (restoreFocus) {
        const trigger = triggerRefs.current.get(clusterId);
        if (trigger && document.activeElement !== trigger) {
          suppressNextFocusClusterIdRef.current = clusterId;
          try {
            trigger.focus({ preventScroll: true });
          } finally {
            suppressNextFocusClusterIdRef.current = null;
          }
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (onHighlightSampleChange) {
      onHighlightSampleChange(activeSampleIndex);
    } else {
      highlightStore?.setActiveSampleIndex(activeSampleIndex);
    }
  }, [activeSampleIndex, onHighlightSampleChange, highlightStore]);

  useEffect(() => {
    onActiveClusterChange?.(activeClusterId);
  }, [activeClusterId, onActiveClusterChange]);

  useEffect(() => {
    if (!activeClusterId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      dismissCluster(activeClusterId, { restoreFocus: true });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeClusterId, dismissCluster]);

  useEffect(() => {
    if (!resolvedPinnedCluster) return;
    const pinnedId = resolvedPinnedCluster.id;
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target;
      const activeItem = itemRefs.current.get(pinnedId);
      if (target instanceof Node && activeItem?.contains(target)) {
        return;
      }
      dismissCluster(pinnedId, { restoreFocus: false });
    };
    document.addEventListener("click", onDocumentClick);
    return () => document.removeEventListener("click", onDocumentClick);
  }, [resolvedPinnedCluster, dismissCluster]);

  const cleanupCallbacksRef = useRef({
    onHighlightSampleChange,
    onActiveClusterChange,
    highlightStore,
  });
  useLayoutEffect(() => {
    cleanupCallbacksRef.current = {
      onHighlightSampleChange,
      onActiveClusterChange,
      highlightStore,
    };
  });
  useLayoutEffect(
    () => () => {
      setPinnedClusterId(null);
      setPreviewClusterId(null);
      setActiveMemberSampleIndex(null);
      setPopupPage(0);
      const {
        onHighlightSampleChange: notifyHighlight,
        onActiveClusterChange: notifyCluster,
        highlightStore: store,
      } = cleanupCallbacksRef.current;
      if (notifyHighlight) {
        notifyHighlight(null);
      } else {
        store?.setActiveSampleIndex(null);
      }
      notifyCluster?.(null);
    },
    [],
  );

  if (clusters.length === 0) return null;

  return (
    <ul
      aria-label={tAnalytics("waypointsStrip")}
      data-testid="elevation-waypoint-strip"
      className="relative m-0 h-11 w-full list-none p-0"
    >
      {clusters.map((cluster) => {
        const markerX = plotArea.x + cluster.pixelX;
        const isOpen = activeClusterId === cluster.id;
        const isClusterPinned = isOpen && isPinned;
        const count = cluster.waypoints.length;
        const single = count === 1 ? cluster.waypoints[0] : null;
        const categoryLabel = tMap(`categories.${cluster.category}`);
        const distanceLabel = formatTrackDistance(
          single ? single.distanceMeters : cluster.distanceMeters,
          locale,
        );
        const triggerLabel = single
          ? tAnalytics("waypointMarkerLabel", {
              name: single.name || tMap("waypoint"),
              category: categoryLabel,
              distance: distanceLabel,
            })
          : tAnalytics("waypointClusterLabel", {
              count,
              category: categoryLabel,
              firstName: cluster.waypoints[0].name || tMap("waypoint"),
              distance: distanceLabel,
            });
        const maxPage = Math.max(
          0,
          Math.ceil(count / WAYPOINT_POPUP_PAGE_SIZE) - 1,
        );
        const clampedPage = Math.min(popupPage, maxPage);
        const popoverLeft = `clamp(0px, calc(${markerX}px - 10rem), max(0px, calc(100% - 20rem)))`;

        return (
          <li
            key={cluster.id}
            ref={(node) => {
              if (node) itemRefs.current.set(cluster.id, node);
              else itemRefs.current.delete(cluster.id);
            }}
            className="m-0 p-0"
            onPointerDown={(event) => {
              lastPointerTypeRef.current = event.pointerType;
            }}
            onPointerMove={(event) => {
              if (event.pointerType === "mouse") {
                lastPointerTypeRef.current = "mouse";
              }
            }}
            onMouseEnter={() => {
              if (lastPointerTypeRef.current === "touch") return;
              if (resolvedPinnedCluster !== null) return;
              setPreviewClusterId(cluster.id);
              setActiveMemberSampleIndex(null);
              setPopupPage(0);
            }}
            onMouseLeave={() => {
              if (lastPointerTypeRef.current === "touch") return;
              if (resolvedPinnedCluster !== null) return;
              setPreviewClusterId((current) =>
                current === cluster.id ? null : current,
              );
              setActiveMemberSampleIndex(null);
            }}
            onBlur={(event) => {
              const nextFocused = event.relatedTarget;
              if (
                nextFocused instanceof Node &&
                event.currentTarget.contains(nextFocused)
              ) {
                return;
              }
              setPreviewClusterId((current) =>
                current === cluster.id ? null : current,
              );
              if (nextFocused instanceof Node) {
                setPinnedClusterId((current) =>
                  current === cluster.id ? null : current,
                );
              }
            }}
          >
            <button
              ref={(node) => {
                if (node) triggerRefs.current.set(cluster.id, node);
                else triggerRefs.current.delete(cluster.id);
              }}
              type="button"
              data-testid="elevation-waypoint-marker"
              data-waypoint-count={count}
              data-waypoint-category={cluster.category}
              data-sample-index={cluster.sampleIndex}
              aria-label={triggerLabel}
              aria-haspopup="dialog"
              aria-expanded={isOpen}
              style={{ left: `${markerX}px` }}
              className="group absolute top-0 inline-flex size-11 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onFocus={() => {
                if (suppressNextFocusClusterIdRef.current === cluster.id) {
                  suppressNextFocusClusterIdRef.current = null;
                  return;
                }
                if (
                  pinnedClusterId !== null &&
                  pinnedClusterId !== cluster.id
                ) {
                  setPinnedClusterId(null);
                }
                setPreviewClusterId(cluster.id);
                setActiveMemberSampleIndex(null);
                setPopupPage(0);
              }}
              onClick={(event) => {
                event.stopPropagation();
                if (pinnedClusterId === cluster.id) {
                  setPinnedClusterId(null);
                  setPreviewClusterId(null);
                  setActiveMemberSampleIndex(null);
                  setPopupPage(0);
                } else {
                  setPinnedClusterId(cluster.id);
                  setPreviewClusterId(null);
                  setActiveMemberSampleIndex(null);
                  setPopupPage(0);
                }
              }}
            >
              <span
                className={cn(
                  "relative flex size-8 shrink-0 items-center justify-center rounded-full border bg-background text-primary shadow-xs transition-colors duration-150",
                  isOpen
                    ? "border-primary ring-2 ring-primary/30"
                    : "border-border/70 group-hover:border-primary/80",
                )}
              >
                <WaypointIcon category={cluster.category} size={18} />
                {count > 1 && (
                  <span
                    aria-hidden="true"
                    data-testid="elevation-waypoint-count"
                    className="absolute -top-1 -right-1 min-w-4 rounded-full bg-primary px-1 py-0.5 text-center text-[10px] leading-none font-semibold text-primary-foreground tabular-nums shadow-xs"
                  >
                    {count}
                  </span>
                )}
              </span>
            </button>
            {isOpen && (
              <div
                style={{ left: popoverLeft }}
                className="absolute top-full z-(--z-popover) w-80 max-w-full pt-1"
              >
                <div
                  role="dialog"
                  aria-modal="false"
                  aria-labelledby={headingId}
                  data-testid="elevation-waypoint-popover"
                  data-pinned={isClusterPinned ? "true" : "false"}
                  className="max-h-64 overflow-y-auto rounded-lg border border-border/80 bg-popover/95 p-3 text-sm text-popover-foreground shadow-md backdrop-blur-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      id={headingId}
                      className="min-w-0 text-sm font-semibold tracking-tight text-balance whitespace-pre-wrap wrap-anywhere"
                    >
                      {single
                        ? single.name || tMap("waypoint")
                        : tMap("waypointCount", { count })}
                    </h3>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      tabIndex={isClusterPinned ? undefined : -1}
                      className="size-11 shrink-0"
                      aria-label={tMap("closeWaypoints")}
                      onClick={(event) => {
                        event.stopPropagation();
                        dismissCluster(cluster.id, { restoreFocus: true });
                      }}
                    >
                      <XIcon size={18} aria-hidden="true" />
                    </Button>
                  </div>
                  {single ? (
                    <div className="mt-1 space-y-2 whitespace-pre-wrap wrap-anywhere">
                      <p className="flex items-center gap-2 text-sm">
                        <WaypointIcon
                          category={single.category}
                          size={18}
                          className="text-primary"
                        />
                        <span>{tMap(`categories.${single.category}`)}</span>
                      </p>
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs tabular-nums">
                        <div>
                          <dt className="text-muted-foreground">
                            {tAnalytics("distanceAxis")}
                          </dt>
                          <dd className="font-medium text-popover-foreground">
                            {formatTrackDistance(single.distanceMeters, locale)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">
                            {tAnalytics("elevationAxis")}
                          </dt>
                          <dd className="font-medium text-popover-foreground">
                            {single.elevationMeters !== null
                              ? formatTrackElevation(
                                  single.elevationMeters,
                                  locale,
                                )
                              : tAnalytics("missingValue")}
                          </dd>
                        </div>
                      </dl>
                      {single.description ? (
                        <p className="text-sm text-pretty whitespace-pre-wrap wrap-anywhere text-muted-foreground">
                          {single.description}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <>
                      <ol
                        start={clampedPage * WAYPOINT_POPUP_PAGE_SIZE + 1}
                        className="mt-1 space-y-2"
                      >
                        {cluster.waypoints
                          .slice(
                            clampedPage * WAYPOINT_POPUP_PAGE_SIZE,
                            (clampedPage + 1) * WAYPOINT_POPUP_PAGE_SIZE,
                          )
                          .map((waypoint) => (
                            <li key={waypoint.id}>
                              <button
                                type="button"
                                tabIndex={isClusterPinned ? undefined : -1}
                                data-testid="elevation-waypoint-member"
                                data-sample-index={waypoint.sampleIndex}
                                className="w-full cursor-pointer rounded-md border border-transparent p-2 text-left transition-colors hover:border-border/70 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                onMouseEnter={() =>
                                  setActiveMemberSampleIndex(
                                    waypoint.sampleIndex,
                                  )
                                }
                                onMouseLeave={() =>
                                  setActiveMemberSampleIndex((current) =>
                                    current === waypoint.sampleIndex
                                      ? null
                                      : current,
                                  )
                                }
                                onFocus={() =>
                                  setActiveMemberSampleIndex(
                                    waypoint.sampleIndex,
                                  )
                                }
                                onBlur={() =>
                                  setActiveMemberSampleIndex((current) =>
                                    current === waypoint.sampleIndex
                                      ? null
                                      : current,
                                  )
                                }
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setPinnedClusterId(cluster.id);
                                  setPreviewClusterId(null);
                                  setActiveMemberSampleIndex(
                                    waypoint.sampleIndex,
                                  );
                                }}
                              >
                                <span className="block text-sm font-semibold whitespace-pre-wrap wrap-anywhere">
                                  {waypoint.name || tMap("waypoint")}
                                </span>
                                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-popover-foreground">
                                  <WaypointIcon
                                    category={waypoint.category}
                                    size={16}
                                    className="text-primary"
                                  />
                                  <span>
                                    {tMap(`categories.${waypoint.category}`)}
                                  </span>
                                </span>
                                <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                                  <span>
                                    {tAnalytics("distanceAxis")}:{" "}
                                    <strong className="font-medium text-popover-foreground">
                                      {formatTrackDistance(
                                        waypoint.distanceMeters,
                                        locale,
                                      )}
                                    </strong>
                                  </span>
                                  <span>
                                    {tAnalytics("elevationAxis")}:{" "}
                                    <strong className="font-medium text-popover-foreground">
                                      {waypoint.elevationMeters !== null
                                        ? formatTrackElevation(
                                            waypoint.elevationMeters,
                                            locale,
                                          )
                                        : tAnalytics("missingValue")}
                                    </strong>
                                  </span>
                                </span>
                                {waypoint.description ? (
                                  <span className="mt-1 block text-xs text-pretty whitespace-pre-wrap wrap-anywhere text-muted-foreground">
                                    {waypoint.description}
                                  </span>
                                ) : null}
                              </button>
                            </li>
                          ))}
                      </ol>
                      {count > WAYPOINT_POPUP_PAGE_SIZE && (
                        <div
                          role="group"
                          aria-label={tMap("waypointPages")}
                          className="mt-3 flex flex-wrap items-center gap-1 border-t border-border/60 pt-2 text-xs"
                        >
                          <span aria-live="polite" className="tabular-nums">
                            {tMap("waypointRange", {
                              first: clampedPage * WAYPOINT_POPUP_PAGE_SIZE + 1,
                              last: Math.min(
                                (clampedPage + 1) * WAYPOINT_POPUP_PAGE_SIZE,
                                count,
                              ),
                              total: count,
                            })}
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            tabIndex={isClusterPinned ? undefined : -1}
                            className="min-h-11"
                            disabled={clampedPage === 0}
                            onClick={(event) => {
                              event.stopPropagation();
                              setPinnedClusterId(cluster.id);
                              setPreviewClusterId(null);
                              setActiveMemberSampleIndex(null);
                              setPopupPage(Math.max(0, clampedPage - 1));
                            }}
                          >
                            {tMap("previousWaypoints")}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            tabIndex={isClusterPinned ? undefined : -1}
                            className="min-h-11"
                            disabled={
                              (clampedPage + 1) * WAYPOINT_POPUP_PAGE_SIZE >=
                              count
                            }
                            onClick={(event) => {
                              event.stopPropagation();
                              setPinnedClusterId(cluster.id);
                              setPreviewClusterId(null);
                              setActiveMemberSampleIndex(null);
                              setPopupPage(clampedPage + 1);
                            }}
                          >
                            {tMap("nextWaypoints")}
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
