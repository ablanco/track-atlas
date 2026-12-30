"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { ProjectedChartWaypoint } from "@/tracks/chart-waypoints";

export type TrackHighlightStore = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => number | null;
  setActiveSampleIndex: (next: number | null) => void;
  subscribeWaypoints: (listener: () => void) => () => void;
  getWaypointsSnapshot: () => readonly ProjectedChartWaypoint[];
  setChartWaypoints: (next: readonly ProjectedChartWaypoint[]) => void;
};

const EMPTY_CHART_WAYPOINTS: readonly ProjectedChartWaypoint[] = Object.freeze(
  [],
);

function normalizeSampleIndex(value: number | null): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0)
    return null;
  return value === 0 ? 0 : value;
}

/** External store with isolated slices so hover and waypoint updates only re-render their own subscribers. */
export function createTrackHighlightStore(): TrackHighlightStore {
  let current: number | null = null;
  const listeners = new Set<() => void>();
  let currentWaypoints: readonly ProjectedChartWaypoint[] =
    EMPTY_CHART_WAYPOINTS;
  const waypointListeners = new Set<() => void>();

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      return current;
    },
    setActiveSampleIndex(next) {
      const normalized = normalizeSampleIndex(next);
      if (Object.is(normalized, current)) return;
      current = normalized;
      for (const listener of listeners) listener();
    },
    subscribeWaypoints(listener) {
      waypointListeners.add(listener);
      return () => {
        waypointListeners.delete(listener);
      };
    },
    getWaypointsSnapshot() {
      return currentWaypoints;
    },
    setChartWaypoints(next) {
      const normalized = next.length === 0 ? EMPTY_CHART_WAYPOINTS : next;
      if (Object.is(normalized, currentWaypoints)) return;
      currentWaypoints = normalized;
      for (const listener of waypointListeners) listener();
    },
  };
}

const TrackHighlightContext = createContext<TrackHighlightStore | null>(null);

const noopSubscribe = () => () => {};
const nullSnapshot = () => null;
const emptyWaypointsSnapshot = () => EMPTY_CHART_WAYPOINTS;

export function TrackHighlightProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => createTrackHighlightStore());

  useLayoutEffect(
    () => () => {
      // Activity retains hidden routes. Clear both hover state and private
      // projected waypoints synchronously on unmount or Activity hide.
      store.setActiveSampleIndex(null);
      store.setChartWaypoints(EMPTY_CHART_WAYPOINTS);
    },
    [store],
  );

  useEffect(() => {
    const clearHighlight = () => store.setActiveSampleIndex(null);
    const onVisibilityChange = () => {
      if (document.hidden) clearHighlight();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", clearHighlight);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", clearHighlight);
      clearHighlight();
    };
  }, [store]);

  return (
    <TrackHighlightContext value={store}>{children}</TrackHighlightContext>
  );
}

export function useTrackHighlightStore(): TrackHighlightStore | null {
  return useContext(TrackHighlightContext);
}

export function useActiveTrackSampleIndex(): number | null {
  const store = useTrackHighlightStore();
  return useSyncExternalStore(
    store ? store.subscribe : noopSubscribe,
    store ? store.getSnapshot : nullSnapshot,
    nullSnapshot,
  );
}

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

export function useTrackChartWaypoints(
  enabled = true,
): readonly ProjectedChartWaypoint[] {
  const store = useTrackHighlightStore();
  return useSyncExternalStore(
    enabled && store ? store.subscribeWaypoints : noopSubscribe,
    enabled && store ? store.getWaypointsSnapshot : emptyWaypointsSnapshot,
    emptyWaypointsSnapshot,
  );
}
