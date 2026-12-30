"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTranslations } from "next-intl";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { cn } from "cn";
import type { ChartWaypointCluster } from "@/tracks/chart-waypoints";
import { formatTrackDistance, formatTrackElevation } from "@/tracks/format";
import { Button } from "./ui/button";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "./ui/popover";
import { WAYPOINT_POPUP_PAGE_SIZE, WaypointPages } from "./waypoint-pages";
import { WaypointIcon } from "./waypoint-icon";
import { useTrackHighlightStore } from "./track-highlight-context";

type PopoverState = {
  pinnedClusterId: string | null;
  previewClusterId: string | null;
  hoveredMemberSampleIndex: number | null;
  focusedMemberSampleIndex: number | null;
  selectedMemberSampleIndex: number | null;
  popupPage: number;
};

const INITIAL_POPOVER_STATE: PopoverState = {
  pinnedClusterId: null,
  previewClusterId: null,
  hoveredMemberSampleIndex: null,
  focusedMemberSampleIndex: null,
  selectedMemberSampleIndex: null,
  popupPage: 0,
};

export function ElevationChartWaypoints({
  clusters,
  plotArea,
  locale,
  boundaryElement,
  onHighlightSampleChange,
  onActiveClusterChange,
}: {
  clusters: readonly ChartWaypointCluster[];
  plotArea: { x: number; width: number };
  locale: string;
  boundaryElement?: HTMLElement | null;
  onHighlightSampleChange?: (sampleIndex: number | null) => void;
  onActiveClusterChange?: (clusterId: string | null) => void;
}) {
  const tAnalytics = useTranslations("Tracks.analytics");
  const tMap = useTranslations("Tracks.map");
  const highlightStore = useTrackHighlightStore();

  const [popoverState, setPopoverState] = useState<PopoverState>(
    INITIAL_POPOVER_STATE,
  );

  const triggerRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const popupRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const suppressNextFocusClusterIdRef = useRef<string | null>(null);
  const restoreFocusClusterIdRef = useRef<string | null>(null);

  const resolvedPinnedCluster = popoverState.pinnedClusterId
    ? (clusters.find(
        (cluster) => cluster.id === popoverState.pinnedClusterId,
      ) ?? null)
    : null;
  const resolvedPreviewCluster = popoverState.previewClusterId
    ? (clusters.find(
        (cluster) => cluster.id === popoverState.previewClusterId,
      ) ?? null)
    : null;

  // Clear stale cluster IDs whenever re-clustering removes them so resizing
  // away and back never spontaneously reopens a previously dismissed cluster.
  if (
    (popoverState.pinnedClusterId !== null && resolvedPinnedCluster === null) ||
    (popoverState.previewClusterId !== null && resolvedPreviewCluster === null)
  ) {
    setPopoverState((current) => {
      const nextPinned =
        current.pinnedClusterId !== null &&
        clusters.some((cluster) => cluster.id === current.pinnedClusterId)
          ? current.pinnedClusterId
          : null;
      const nextPreview =
        current.previewClusterId !== null &&
        clusters.some((cluster) => cluster.id === current.previewClusterId)
          ? current.previewClusterId
          : null;
      if (nextPinned === null && nextPreview === null) {
        return INITIAL_POPOVER_STATE;
      }
      return {
        ...current,
        pinnedClusterId: nextPinned,
        previewClusterId: nextPreview,
      };
    });
  }

  const activeCluster = resolvedPinnedCluster ?? resolvedPreviewCluster;
  const isPinned = resolvedPinnedCluster !== null;
  const activeClusterId = activeCluster?.id ?? null;

  const resolveMemberSampleIndex = (sampleIndex: number | null) =>
    activeCluster &&
    sampleIndex !== null &&
    activeCluster.waypoints.some(
      (waypoint) => waypoint.sampleIndex === sampleIndex,
    )
      ? sampleIndex
      : null;

  const activeSampleIndex = activeCluster
    ? (resolveMemberSampleIndex(popoverState.hoveredMemberSampleIndex) ??
      resolveMemberSampleIndex(popoverState.focusedMemberSampleIndex) ??
      resolveMemberSampleIndex(popoverState.selectedMemberSampleIndex) ??
      activeCluster.sampleIndex)
    : null;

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
    if (activeClusterId !== null) return;
    const clusterId = restoreFocusClusterIdRef.current;
    if (!clusterId) return;
    restoreFocusClusterIdRef.current = null;
    const trigger = triggerRefs.current.get(clusterId);
    if (!trigger || document.activeElement === trigger) return;
    suppressNextFocusClusterIdRef.current = clusterId;
    try {
      trigger.focus({ preventScroll: true });
    } finally {
      suppressNextFocusClusterIdRef.current = null;
    }
  }, [activeClusterId]);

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
      restoreFocusClusterIdRef.current = null;
      suppressNextFocusClusterIdRef.current = null;
      setPopoverState(INITIAL_POPOVER_STATE);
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
        const clampedPage = Math.min(popoverState.popupPage, maxPage);

        return (
          <li key={cluster.id} className="m-0 p-0">
            <Popover
              modal={false}
              open={isOpen}
              onOpenChange={(nextOpen, eventDetails) => {
                const { reason } = eventDetails;

                if (reason === "trigger-hover") {
                  if (nextOpen) {
                    if (popoverState.pinnedClusterId !== null) {
                      eventDetails.cancel();
                      return;
                    }
                    setPopoverState({
                      ...INITIAL_POPOVER_STATE,
                      previewClusterId: cluster.id,
                    });
                    return;
                  }

                  if (popoverState.pinnedClusterId === cluster.id) {
                    eventDetails.cancel();
                    return;
                  }

                  const activeEl = document.activeElement;
                  const triggerEl = triggerRefs.current.get(cluster.id);
                  const popupEl = popupRefs.current.get(cluster.id);
                  if (
                    activeEl instanceof Node &&
                    (triggerEl?.contains(activeEl) ||
                      popupEl?.contains(activeEl))
                  ) {
                    eventDetails.cancel();
                    return;
                  }

                  restoreFocusClusterIdRef.current = null;
                  setPopoverState((current) =>
                    current.previewClusterId === cluster.id
                      ? INITIAL_POPOVER_STATE
                      : current,
                  );
                  return;
                }

                if (reason === "trigger-press") {
                  if (popoverState.pinnedClusterId === cluster.id) {
                    restoreFocusClusterIdRef.current = null;
                    setPopoverState(INITIAL_POPOVER_STATE);
                  } else {
                    if (!nextOpen) {
                      eventDetails.cancel();
                    }
                    restoreFocusClusterIdRef.current = null;
                    setPopoverState({
                      ...INITIAL_POPOVER_STATE,
                      pinnedClusterId: cluster.id,
                    });
                  }
                  return;
                }

                if (!nextOpen) {
                  let shouldRestoreFocus = false;
                  if (reason === "close-press") {
                    shouldRestoreFocus = true;
                  } else if (reason === "escape-key") {
                    const activeEl = document.activeElement;
                    const triggerEl = triggerRefs.current.get(cluster.id);
                    const popupEl = popupRefs.current.get(cluster.id);
                    const focusInsideCluster =
                      activeEl instanceof Node &&
                      Boolean(
                        triggerEl?.contains(activeEl) ||
                        popupEl?.contains(activeEl),
                      );
                    shouldRestoreFocus = isClusterPinned || focusInsideCluster;
                  }

                  restoreFocusClusterIdRef.current = shouldRestoreFocus
                    ? cluster.id
                    : null;
                  setPopoverState((current) =>
                    current.pinnedClusterId === cluster.id ||
                    current.previewClusterId === cluster.id
                      ? INITIAL_POPOVER_STATE
                      : current,
                  );
                }
              }}
            >
              <PopoverTrigger
                ref={(node) => {
                  if (node) triggerRefs.current.set(cluster.id, node);
                  else triggerRefs.current.delete(cluster.id);
                }}
                openOnHover
                delay={0}
                closeDelay={0}
                data-testid="elevation-waypoint-marker"
                data-waypoint-count={count}
                data-waypoint-category={cluster.category}
                data-sample-index={cluster.sampleIndex}
                aria-label={triggerLabel}
                style={{ left: `${markerX}px` }}
                className="group absolute top-0 inline-flex size-11 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onFocus={() => {
                  if (suppressNextFocusClusterIdRef.current === cluster.id) {
                    suppressNextFocusClusterIdRef.current = null;
                    return;
                  }
                  suppressNextFocusClusterIdRef.current = null;
                  setPopoverState((current) => {
                    if (current.pinnedClusterId === cluster.id) {
                      return current;
                    }
                    return {
                      ...INITIAL_POPOVER_STATE,
                      previewClusterId: cluster.id,
                    };
                  });
                }}
                onBlur={(event) => {
                  if (isClusterPinned) return;
                  const nextFocused = event.relatedTarget;
                  const popupEl = popupRefs.current.get(cluster.id);
                  if (
                    nextFocused instanceof Node &&
                    (event.currentTarget.contains(nextFocused) ||
                      popupEl?.contains(nextFocused))
                  ) {
                    return;
                  }
                  setPopoverState((current) =>
                    current.previewClusterId === cluster.id
                      ? INITIAL_POPOVER_STATE
                      : current,
                  );
                }}
                onKeyDown={(event) => {
                  if (event.key === "Tab" && isOpen && !isClusterPinned) {
                    // Close unpinned focus preview synchronously so Base UI
                    // removes its trigger focus guards before Tab advances to
                    // the adjacent marker button.
                    restoreFocusClusterIdRef.current = null;
                    flushSync(() => {
                      setPopoverState((current) =>
                        current.previewClusterId === cluster.id
                          ? INITIAL_POPOVER_STATE
                          : current,
                      );
                    });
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
              </PopoverTrigger>
              {isOpen && (
                <PopoverContent
                  ref={(node) => {
                    if (node) popupRefs.current.set(cluster.id, node);
                    else popupRefs.current.delete(cluster.id);
                  }}
                  side="bottom"
                  align="center"
                  sideOffset={4}
                  collisionBoundary={boundaryElement ?? undefined}
                  collisionPadding={8}
                  collisionAvoidance={{
                    side: "flip",
                    align: "shift",
                    fallbackAxisSide: "none",
                  }}
                  initialFocus={false}
                  finalFocus={() => {
                    if (restoreFocusClusterIdRef.current !== cluster.id) {
                      return false;
                    }
                    restoreFocusClusterIdRef.current = null;
                    const trigger = triggerRefs.current.get(cluster.id);
                    if (!trigger || document.activeElement === trigger) {
                      return false;
                    }
                    suppressNextFocusClusterIdRef.current = cluster.id;
                    return trigger;
                  }}
                  data-testid="elevation-waypoint-popover"
                  data-pinned={isClusterPinned ? "true" : "false"}
                  className="max-h-[min(16rem,var(--available-height,16rem))] rounded-lg border-border/80 bg-popover/95 p-3 text-sm backdrop-blur-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <PopoverTitle
                      render={<h3 />}
                      className="min-w-0 text-sm font-semibold tracking-tight text-balance whitespace-pre-wrap wrap-anywhere"
                    >
                      {single
                        ? single.name || tMap("waypoint")
                        : tMap("waypointCount", { count })}
                    </PopoverTitle>
                    <PopoverClose
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          tabIndex={isClusterPinned ? undefined : -1}
                          className="size-11 shrink-0"
                          aria-label={tMap("closeWaypoints")}
                        />
                      }
                    >
                      <XIcon size={18} aria-hidden="true" />
                    </PopoverClose>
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
                                  setPopoverState((current) => ({
                                    ...current,
                                    hoveredMemberSampleIndex:
                                      waypoint.sampleIndex,
                                  }))
                                }
                                onMouseLeave={() =>
                                  setPopoverState((current) =>
                                    current.hoveredMemberSampleIndex ===
                                    waypoint.sampleIndex
                                      ? {
                                          ...current,
                                          hoveredMemberSampleIndex: null,
                                        }
                                      : current,
                                  )
                                }
                                onFocus={() =>
                                  setPopoverState((current) => ({
                                    ...current,
                                    focusedMemberSampleIndex:
                                      waypoint.sampleIndex,
                                    hoveredMemberSampleIndex: null,
                                  }))
                                }
                                onBlur={() =>
                                  setPopoverState((current) =>
                                    current.focusedMemberSampleIndex ===
                                    waypoint.sampleIndex
                                      ? {
                                          ...current,
                                          focusedMemberSampleIndex: null,
                                        }
                                      : current,
                                  )
                                }
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setPopoverState((current) => ({
                                    ...current,
                                    pinnedClusterId: cluster.id,
                                    previewClusterId: null,
                                    selectedMemberSampleIndex:
                                      waypoint.sampleIndex,
                                    hoveredMemberSampleIndex: null,
                                  }));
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
                        <WaypointPages
                          page={clampedPage}
                          size={WAYPOINT_POPUP_PAGE_SIZE}
                          total={count}
                          tabIndex={isClusterPinned ? undefined : -1}
                          className="mt-3 border-t border-border/60 pt-2"
                          change={(nextPage) =>
                            setPopoverState((current) => ({
                              ...current,
                              pinnedClusterId: cluster.id,
                              previewClusterId: null,
                              hoveredMemberSampleIndex: null,
                              focusedMemberSampleIndex: null,
                              selectedMemberSampleIndex: null,
                              popupPage: Math.max(0, nextPage),
                            }))
                          }
                        />
                      )}
                    </>
                  )}
                </PopoverContent>
              )}
            </Popover>
          </li>
        );
      })}
    </ul>
  );
}
