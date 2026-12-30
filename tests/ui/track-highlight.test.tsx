import assert from "node:assert/strict";
import { test } from "node:test";
import { Activity, act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createTrackHighlightStore,
  TrackHighlightProvider,
  useActiveTrackSampleIndex,
  useTrackChartWaypoints,
  useTrackHighlightStore,
  type TrackHighlightStore,
} from "@/components/track-highlight-context";
import type { ProjectedChartWaypoint } from "@/tracks/chart-waypoints";

function sampleWaypoint(
  overrides: Partial<ProjectedChartWaypoint> = {},
): ProjectedChartWaypoint {
  return {
    id: "wpt-0",
    sourceIndex: 0,
    name: "Spring",
    description: "Cold water",
    category: "drinkingWater",
    distanceMeters: 1200,
    lateralDistanceMeters: 12,
    sampleIndex: 15,
    elevationMeters: 420,
    ...overrides,
  };
}

class MiniNode extends EventTarget {
  nodeType: number;
  nodeName: string;
  ownerDocument: MiniDocument | null;
  parentNode: MiniNode | null = null;
  childNodes: MiniNode[] = [];
  nodeValue: string | null = null;

  constructor(
    nodeType: number,
    nodeName: string,
    ownerDocument: MiniDocument | null,
  ) {
    super();
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.ownerDocument = ownerDocument;
  }

  get firstChild(): MiniNode | null {
    return this.childNodes[0] ?? null;
  }

  get lastChild(): MiniNode | null {
    return this.childNodes[this.childNodes.length - 1] ?? null;
  }

  get nextSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return index >= 0 ? (this.parentNode.childNodes[index + 1] ?? null) : null;
  }

  get previousSibling(): MiniNode | null {
    if (!this.parentNode) return null;
    const index = this.parentNode.childNodes.indexOf(this);
    return index > 0 ? (this.parentNode.childNodes[index - 1] ?? null) : null;
  }

  get textContent(): string {
    if (this.nodeType === 3) return this.nodeValue ?? "";
    return this.childNodes.map((child) => child.textContent).join("");
  }

  set textContent(value: string) {
    if (this.nodeType === 3) {
      this.nodeValue = String(value);
      return;
    }
    for (const child of this.childNodes) child.parentNode = null;
    this.childNodes = [];
    if (value !== "" && this.ownerDocument) {
      this.appendChild(this.ownerDocument.createTextNode(String(value)));
    }
  }

  appendChild<T extends MiniNode>(child: T): T {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }

  insertBefore<T extends MiniNode>(child: T, before: MiniNode | null): T {
    if (!before) return this.appendChild(child);
    if (child.parentNode) child.parentNode.removeChild(child);
    const index = this.childNodes.indexOf(before);
    child.parentNode = this;
    if (index === -1) this.childNodes.push(child);
    else this.childNodes.splice(index, 0, child);
    return child;
  }

  removeChild<T extends MiniNode>(child: T): T {
    const index = this.childNodes.indexOf(child);
    if (index >= 0) this.childNodes.splice(index, 1);
    child.parentNode = null;
    return child;
  }
}

class MiniElement extends MiniNode {
  tagName: string;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  style: Record<string, string> = {};
  attributes = new Map<string, string>();

  constructor(tagName: string, ownerDocument: MiniDocument) {
    super(1, tagName.toUpperCase(), ownerDocument);
    this.tagName = tagName.toUpperCase();
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
}

class MiniDocument extends MiniNode {
  hidden = false;
  defaultView: MiniWindow;
  documentElement: MiniElement;
  body: MiniElement;
  activeElement: MiniElement | null = null;

  constructor(win: MiniWindow) {
    super(9, "#document", null);
    this.defaultView = win;
    this.documentElement = new MiniElement("html", this);
    this.body = new MiniElement("body", this);
    this.appendChild(this.documentElement);
    this.documentElement.appendChild(this.body);
  }

  createElement(tag: string): MiniElement {
    return new MiniElement(tag, this);
  }

  createTextNode(text: string): MiniNode {
    const node = new MiniNode(3, "#text", this);
    node.nodeValue = String(text);
    return node;
  }

  createComment(text: string): MiniNode {
    const node = new MiniNode(8, "#comment", this);
    node.nodeValue = String(text);
    return node;
  }
}

class MiniWindow extends EventTarget {
  document!: MiniDocument;
  HTMLElement = MiniElement;
  HTMLIFrameElement = class extends MiniElement {};
  Node = MiniNode;
}

function withMiniDom(
  fn: (env: {
    window: MiniWindow;
    document: MiniDocument;
    container: MiniElement;
  }) => void,
) {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevAct = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
    .IS_REACT_ACT_ENVIRONMENT;

  const win = new MiniWindow();
  const doc = new MiniDocument(win);
  win.document = doc;
  const container = doc.createElement("div");
  doc.body.appendChild(container);

  Object.defineProperty(globalThis, "window", {
    value: win,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "document", {
    value: doc,
    configurable: true,
    writable: true,
  });
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;

  try {
    fn({ window: win, document: doc, container });
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, "window", {
        value: prevWindow,
        configurable: true,
        writable: true,
      });
    }
    if (prevDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      Object.defineProperty(globalThis, "document", {
        value: prevDocument,
        configurable: true,
        writable: true,
      });
    }
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = prevAct;
  }
}

test("createTrackHighlightStore manages active sample index, validates bounds, and deduplicates notifications", () => {
  const store = createTrackHighlightStore();
  assert.equal(store.getSnapshot(), null);

  let notifications = 0;
  const unsubscribe = store.subscribe(() => {
    notifications += 1;
  });

  // Setting null when already null is a no-op.
  store.setActiveSampleIndex(null);
  assert.equal(store.getSnapshot(), null);
  assert.equal(notifications, 0);

  // Invalid inputs normalize to null and do not fire while already null.
  for (const invalid of [
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    -Infinity,
  ]) {
    store.setActiveSampleIndex(invalid);
    assert.equal(store.getSnapshot(), null);
    assert.equal(notifications, 0);
  }

  // Valid non-negative integer updates snapshot and notifies once.
  store.setActiveSampleIndex(0);
  assert.equal(store.getSnapshot(), 0);
  assert.equal(notifications, 1);

  // Repeating the same value (including -0) is a no-op.
  store.setActiveSampleIndex(0);
  store.setActiveSampleIndex(-0);
  assert.equal(store.getSnapshot(), 0);
  assert.equal(notifications, 1);

  // Moving to another sample index notifies once.
  store.setActiveSampleIndex(42);
  assert.equal(store.getSnapshot(), 42);
  assert.equal(notifications, 2);

  // Invalid input from an active state resets to null and notifies once.
  store.setActiveSampleIndex(-3);
  assert.equal(store.getSnapshot(), null);
  assert.equal(notifications, 3);

  // Unsubscribed listeners are no longer notified.
  unsubscribe();
  store.setActiveSampleIndex(7);
  assert.equal(store.getSnapshot(), 7);
  assert.equal(notifications, 3);
});

test("createTrackHighlightStore isolates sample index and chart waypoint slices and deduplicates empty/same updates", () => {
  const store = createTrackHighlightStore();
  const initialWaypoints = store.getWaypointsSnapshot();
  assert.deepEqual(initialWaypoints, []);

  let sampleNotifications = 0;
  let waypointNotifications = 0;
  const unsubSample = store.subscribe(() => {
    sampleNotifications += 1;
  });
  const unsubWaypoints = store.subscribeWaypoints(() => {
    waypointNotifications += 1;
  });

  // Empty-to-empty update with a fresh [] deduplicates without notifying.
  store.setChartWaypoints([]);
  assert.equal(store.getWaypointsSnapshot(), initialWaypoints);
  assert.equal(waypointNotifications, 0);
  assert.equal(sampleNotifications, 0);

  // Publishing waypoints notifies ONLY waypoint listeners.
  const firstBatch = [sampleWaypoint()];
  store.setChartWaypoints(firstBatch);
  assert.equal(store.getWaypointsSnapshot(), firstBatch);
  assert.equal(waypointNotifications, 1);
  assert.equal(sampleNotifications, 0);

  // Publishing the identical reference deduplicates without notifying.
  store.setChartWaypoints(firstBatch);
  assert.equal(waypointNotifications, 1);
  assert.equal(sampleNotifications, 0);

  // Publishing activeSampleIndex notifies ONLY sample listeners.
  store.setActiveSampleIndex(15);
  assert.equal(store.getSnapshot(), 15);
  assert.equal(sampleNotifications, 1);
  assert.equal(waypointNotifications, 1);

  // Clearing waypoints back to empty notifies ONLY waypoint listeners once and
  // stabilizes on the shared empty reference.
  store.setChartWaypoints([]);
  assert.equal(store.getWaypointsSnapshot(), initialWaypoints);
  assert.equal(waypointNotifications, 2);
  assert.equal(sampleNotifications, 1);

  // Repeated empty-to-empty clear does not notify.
  store.setChartWaypoints([]);
  assert.equal(waypointNotifications, 2);

  unsubSample();
  unsubWaypoints();
  store.setChartWaypoints([sampleWaypoint({ id: "wpt-1", sourceIndex: 1 })]);
  assert.equal(waypointNotifications, 2);
});

test("highlight and waypoint hooks fall back safely outside TrackHighlightProvider", () => {
  const seenSnapshots: Array<readonly ProjectedChartWaypoint[]> = [];

  function StandaloneProbe() {
    const store = useTrackHighlightStore();
    const index = useActiveTrackSampleIndex();
    const waypoints = useTrackChartWaypoints();
    seenSnapshots.push(waypoints);
    return (
      <output>
        {store === null ? "no-store" : "has-store"}:{String(index)}:
        {waypoints.length}
      </output>
    );
  }

  const html1 = renderToStaticMarkup(<StandaloneProbe />);
  const html2 = renderToStaticMarkup(<StandaloneProbe />);
  assert.equal(html1, "<output>no-store:null:0</output>");
  assert.equal(html2, "<output>no-store:null:0</output>");
  assert.equal(seenSnapshots.length, 2);
  assert.deepEqual(seenSnapshots[0], []);
  assert.equal(seenSnapshots[0], seenSnapshots[1]);
});

test("TrackHighlightProvider supplies a shared store with null initial highlight and empty waypoints without extra DOM", () => {
  const seenStores: unknown[] = [];

  function Consumer({ label }: { label: string }) {
    const store = useTrackHighlightStore();
    const index = useActiveTrackSampleIndex();
    const waypoints = useTrackChartWaypoints();
    seenStores.push(store);
    return (
      <span>
        {label}:{String(index)}:{waypoints.length}
      </span>
    );
  }

  const html = renderToStaticMarkup(
    <TrackHighlightProvider>
      <Consumer label="chart" />
      <Consumer label="map" />
    </TrackHighlightProvider>,
  );

  assert.equal(html, "<span>chart:null:0</span><span>map:null:0</span>");
  assert.equal(seenStores.length, 2);
  assert.notEqual(seenStores[0], null);
  assert.equal(seenStores[0], seenStores[1]);
});

test("React consumers re-render only for their own subscribed slice", () => {
  withMiniDom(({ container }) => {
    const captured: { store: TrackHighlightStore | null } = { store: null };
    let sampleRenders = 0;
    let waypointRenders = 0;

    function StoreCapture() {
      captured.store = useTrackHighlightStore();
      return null;
    }

    function SampleConsumer() {
      sampleRenders += 1;
      const index = useActiveTrackSampleIndex();
      return <span>sample:{String(index)}</span>;
    }

    function WaypointConsumer() {
      waypointRenders += 1;
      const waypoints = useTrackChartWaypoints();
      return <span>waypoints:{waypoints.length}</span>;
    }

    const root = createRoot(container as unknown as HTMLElement);
    act(() => {
      root.render(
        <TrackHighlightProvider>
          <StoreCapture />
          <SampleConsumer />
          <WaypointConsumer />
        </TrackHighlightProvider>,
      );
    });

    const store = captured.store;
    assert.ok(store);
    assert.equal(sampleRenders, 1);
    assert.equal(waypointRenders, 1);
    assert.equal(container.textContent, "sample:nullwaypoints:0");

    // Updating chart waypoints re-renders WaypointConsumer ONLY.
    act(() => {
      store.setChartWaypoints([sampleWaypoint()]);
    });
    assert.equal(sampleRenders, 1);
    assert.equal(waypointRenders, 2);
    assert.equal(container.textContent, "sample:nullwaypoints:1");

    // Updating activeSampleIndex re-renders SampleConsumer ONLY.
    act(() => {
      store.setActiveSampleIndex(9);
    });
    assert.equal(sampleRenders, 2);
    assert.equal(waypointRenders, 2);
    assert.equal(container.textContent, "sample:9waypoints:1");

    // Empty-to-empty waypoint update after clearing does not cause extra renders.
    act(() => {
      store.setChartWaypoints([]);
    });
    assert.equal(waypointRenders, 3);
    act(() => {
      store.setChartWaypoints([]);
    });
    assert.equal(waypointRenders, 3);
    assert.equal(sampleRenders, 2);

    act(() => {
      root.unmount();
    });
  });
});

test("TrackHighlightProvider clears both slices synchronously on unmount and preserves waypoints across tab visibilitychange", () => {
  withMiniDom(({ window, document, container }) => {
    const captured: { store: TrackHighlightStore | null } = { store: null };
    let sampleDuringLayoutUnmount: number | null | undefined;
    let waypointsDuringLayoutUnmount:
      readonly ProjectedChartWaypoint[] | undefined;

    function StoreCapture() {
      captured.store = useTrackHighlightStore();
      return null;
    }

    function LayoutCleanupProbe() {
      useLayoutEffect(
        () => () => {
          sampleDuringLayoutUnmount = captured.store?.getSnapshot();
          waypointsDuringLayoutUnmount = captured.store?.getWaypointsSnapshot();
        },
        [],
      );
      return null;
    }

    const root = createRoot(container as unknown as HTMLElement);
    act(() => {
      root.render(
        <>
          <TrackHighlightProvider>
            <StoreCapture />
          </TrackHighlightProvider>
          <LayoutCleanupProbe />
        </>,
      );
    });

    const store = captured.store;
    assert.ok(store);
    const waypoints = [sampleWaypoint()];
    act(() => {
      store.setActiveSampleIndex(12);
      store.setChartWaypoints(waypoints);
    });
    assert.equal(store.getSnapshot(), 12);
    assert.equal(store.getWaypointsSnapshot(), waypoints);

    // Tab-switching visibilitychange clears activeSampleIndex but keeps loaded chartWaypoints.
    document.hidden = true;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal(store.getSnapshot(), null);
    assert.equal(store.getWaypointsSnapshot(), waypoints);

    // pagehide clears activeSampleIndex but keeps loaded chartWaypoints.
    act(() => {
      store.setActiveSampleIndex(21);
    });
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    assert.equal(store.getSnapshot(), null);
    assert.equal(store.getWaypointsSnapshot(), waypoints);

    // Restore highlight before testing synchronous unmount cleanup.
    act(() => {
      store.setActiveSampleIndex(33);
    });
    assert.equal(store.getSnapshot(), 33);
    assert.equal(store.getWaypointsSnapshot(), waypoints);

    // Unmounting synchronously clears BOTH activeSampleIndex and chartWaypoints
    // during the layout effect commit phase (before passive useEffect cleanups).
    act(() => {
      root.unmount();
    });

    assert.equal(sampleDuringLayoutUnmount, null);
    assert.deepEqual(waypointsDuringLayoutUnmount, []);
    assert.equal(store.getSnapshot(), null);
    assert.deepEqual(store.getWaypointsSnapshot(), []);
  });
});

test("keyed TrackHighlightProvider remount starts with fresh empty waypoints and null highlight", () => {
  withMiniDom(({ container }) => {
    const storesByKey = new Map<string, TrackHighlightStore>();

    function Probe({ trackId }: { trackId: string }) {
      const store = useTrackHighlightStore();
      const index = useActiveTrackSampleIndex();
      const waypoints = useTrackChartWaypoints();
      if (store) storesByKey.set(trackId, store);
      return (
        <span>
          {trackId}:{String(index)}:{waypoints.length}
        </span>
      );
    }

    const root = createRoot(container as unknown as HTMLElement);
    act(() => {
      root.render(
        <TrackHighlightProvider key="track-a">
          <Probe trackId="track-a" />
        </TrackHighlightProvider>,
      );
    });

    const storeA = storesByKey.get("track-a");
    assert.ok(storeA);
    act(() => {
      storeA.setActiveSampleIndex(5);
      storeA.setChartWaypoints([sampleWaypoint()]);
    });
    assert.equal(container.textContent, "track-a:5:1");

    // Switching Track remounts TrackHighlightProvider with a new key.
    act(() => {
      root.render(
        <TrackHighlightProvider key="track-b">
          <Probe trackId="track-b" />
        </TrackHighlightProvider>,
      );
    });

    const storeB = storesByKey.get("track-b");
    assert.ok(storeB);
    assert.notEqual(storeB, storeA);
    // Previous track's store was cleared synchronously on unmount.
    assert.equal(storeA.getSnapshot(), null);
    assert.deepEqual(storeA.getWaypointsSnapshot(), []);
    // New track starts clean with null highlight and empty waypoints.
    assert.equal(storeB.getSnapshot(), null);
    assert.deepEqual(storeB.getWaypointsSnapshot(), []);
    assert.equal(container.textContent, "track-b:null:0");

    act(() => {
      root.unmount();
    });
  });
});

test("Activity hide synchronously clears both slices and restores clean without leaking prior waypoints", () => {
  withMiniDom(({ container }) => {
    const captured: { store: TrackHighlightStore | null } = { store: null };

    function Probe() {
      captured.store = useTrackHighlightStore();
      const index = useActiveTrackSampleIndex();
      const waypoints = useTrackChartWaypoints();
      return (
        <span>
          {String(index)}:{waypoints.length}
        </span>
      );
    }

    const root = createRoot(container as unknown as HTMLElement);
    act(() => {
      root.render(
        <Activity mode="visible">
          <TrackHighlightProvider>
            <Probe />
          </TrackHighlightProvider>
        </Activity>,
      );
    });

    const store = captured.store;
    assert.ok(store);
    act(() => {
      store.setActiveSampleIndex(7);
      store.setChartWaypoints([sampleWaypoint()]);
    });
    assert.equal(store.getSnapshot(), 7);
    assert.equal(store.getWaypointsSnapshot().length, 1);

    // Hiding the Activity clears both slices synchronously even though the
    // provider's React state (store instance) is retained.
    act(() => {
      root.render(
        <Activity mode="hidden">
          <TrackHighlightProvider>
            <Probe />
          </TrackHighlightProvider>
        </Activity>,
      );
    });
    assert.equal(store.getSnapshot(), null);
    assert.deepEqual(store.getWaypointsSnapshot(), []);

    // Restoring visibility starts clean until data is re-fetched and republished.
    act(() => {
      root.render(
        <Activity mode="visible">
          <TrackHighlightProvider>
            <Probe />
          </TrackHighlightProvider>
        </Activity>,
      );
    });
    assert.equal(store.getSnapshot(), null);
    assert.deepEqual(store.getWaypointsSnapshot(), []);
    assert.equal(container.textContent, "null:0");

    act(() => {
      root.unmount();
    });
  });
});
