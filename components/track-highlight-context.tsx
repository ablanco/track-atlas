"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type TrackHighlightStore = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => number | null;
  setActiveSampleIndex: (next: number | null) => void;
};

function normalizeSampleIndex(value: number | null): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0)
    return null;
  return value === 0 ? 0 : value;
}

/** External store so hover updates only re-render the map marker subscriber. */
export function createTrackHighlightStore(): TrackHighlightStore {
  let current: number | null = null;
  const listeners = new Set<() => void>();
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
  };
}

const TrackHighlightContext = createContext<TrackHighlightStore | null>(null);

const noopSubscribe = () => () => {};
const nullSnapshot = () => null;

export function TrackHighlightProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => createTrackHighlightStore());

  useEffect(() => {
    const clear = () => store.setActiveSampleIndex(null);
    const onVisibilityChange = () => {
      if (document.hidden) clear();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", clear);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", clear);
      clear();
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
