import assert from "node:assert/strict";
import { test } from "node:test";
import { Activity, act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "@/messages/en.json";
import esMessages from "@/messages/es.json";
import {
  TrackHighlightProvider,
  useTrackHighlightStore,
  type TrackHighlightStore,
} from "@/components/track-highlight-context";
import {
  createElevationHighlightCoordinator,
  ElevationChartWaypoints,
  WAYPOINT_POPUP_PAGE_SIZE,
} from "@/components/elevation-chart-waypoints";
import type {
  ChartWaypointCluster,
  ProjectedChartWaypoint,
} from "@/tracks/chart-waypoints";
import { formatTrackDistance, formatTrackElevation } from "@/tracks/format";

function makeWaypoint(
  overrides: Partial<ProjectedChartWaypoint> = {},
): ProjectedChartWaypoint {
  return {
    id: "wpt-0",
    sourceIndex: 0,
    name: "Alpine Spring",
    description: "Cold drinking water near the bend.",
    category: "drinkingWater",
    distanceMeters: 1500,
    lateralDistanceMeters: 8,
    sampleIndex: 12,
    elevationMeters: 842.5,
    ...overrides,
  };
}

function makeCluster(
  waypoints: ProjectedChartWaypoint[],
  overrides: Partial<ChartWaypointCluster> = {},
): ChartWaypointCluster {
  const first = waypoints[0];
  const uniform = waypoints.every((w) => w.category === first.category);
  const meanDistance =
    waypoints.reduce((sum, w) => sum + w.distanceMeters, 0) / waypoints.length;
  return {
    id:
      waypoints.length === 1
        ? first.id
        : `cluster-${first.sourceIndex}-${waypoints.length}`,
    distanceMeters: meanDistance,
    pixelX: 120,
    category: uniform ? first.category : "generic",
    sampleIndex: first.sampleIndex,
    waypoints,
    ...overrides,
  };
}

type ListenerEntry = {
  listener: EventListenerOrEventListenerObject;
  capture: boolean;
};

class MiniEvent {
  type: string;
  bubbles: boolean;
  cancelable: boolean;
  defaultPrevented = false;
  cancelBubble = false;
  target: unknown = null;
  currentTarget: unknown = null;
  eventPhase = 0;
  relatedTarget: unknown = null;
  key = "";
  pointerType = "mouse";
  isTrusted = true;
  timeStamp = Date.now();

  constructor(
    type: string,
    init: {
      bubbles?: boolean;
      cancelable?: boolean;
      relatedTarget?: unknown;
      key?: string;
      pointerType?: string;
    } = {},
  ) {
    this.type = type;
    this.bubbles = init.bubbles ?? false;
    this.cancelable = init.cancelable ?? false;
    this.relatedTarget = init.relatedTarget ?? null;
    this.key = init.key ?? "";
    this.pointerType = init.pointerType ?? "mouse";
  }

  preventDefault() {
    if (this.cancelable) this.defaultPrevented = true;
  }

  stopPropagation() {
    this.cancelBubble = true;
  }

  stopImmediatePropagation() {
    this.cancelBubble = true;
  }
}

function getEventPath(start: MiniEventTarget): MiniEventTarget[] {
  const path: MiniEventTarget[] = [];
  let current: MiniEventTarget | null = start;
  while (current) {
    path.push(current);
    if (current instanceof MiniNode && current.parentNode) {
      current = current.parentNode;
    } else if (current instanceof MiniDocument) {
      current = current.defaultView;
    } else {
      current = null;
    }
  }
  return path;
}

class MiniEventTarget {
  private listeners = new Map<string, ListenerEntry[]>();

  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (!listener) return;
    const capture =
      typeof options === "boolean" ? options : Boolean(options?.capture);
    const list = this.listeners.get(type) ?? [];
    if (
      !list.some(
        (entry) => entry.listener === listener && entry.capture === capture,
      )
    ) {
      list.push({ listener, capture });
      this.listeners.set(type, list);
    }
  }

  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) {
    if (!listener) return;
    const capture =
      typeof options === "boolean" ? options : Boolean(options?.capture);
    const list = this.listeners.get(type);
    if (!list) return;
    const next = list.filter(
      (entry) => !(entry.listener === listener && entry.capture === capture),
    );
    if (next.length === 0) this.listeners.delete(type);
    else this.listeners.set(type, next);
  }

  invokeListeners(event: MiniEvent, capturePhase: boolean) {
    const list = this.listeners.get(event.type);
    if (!list) return;
    for (const entry of [...list]) {
      if (entry.capture !== capturePhase) continue;
      event.currentTarget = this;
      if (typeof entry.listener === "function") {
        entry.listener.call(this, event as unknown as Event);
      } else {
        entry.listener.handleEvent(event as unknown as Event);
      }
    }
  }

  dispatchEvent(event: MiniEvent): boolean {
    const path = getEventPath(this);

    event.target = this;
    for (let i = path.length - 1; i >= 1; i--) {
      if (event.cancelBubble) break;
      event.eventPhase = 1;
      path[i].invokeListeners(event, true);
    }
    if (!event.cancelBubble) {
      event.eventPhase = 2;
      this.invokeListeners(event, true);
      this.invokeListeners(event, false);
    }
    if (event.bubbles) {
      for (let i = 1; i < path.length; i++) {
        if (event.cancelBubble) break;
        event.eventPhase = 3;
        path[i].invokeListeners(event, false);
      }
    }
    return !event.defaultPrevented;
  }
}

class MiniNode extends MiniEventTarget {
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

  contains(other: unknown): boolean {
    let cursor = other as MiniNode | null;
    while (cursor) {
      if (cursor === this) return true;
      cursor = cursor.parentNode;
    }
    return false;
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
  namespaceURI: string;
  style: Record<string, string> = {};
  attributes = new Map<string, string>();
  disabled = false;

  constructor(
    tagName: string,
    ownerDocument: MiniDocument,
    namespaceURI = "http://www.w3.org/1999/xhtml",
  ) {
    super(1, tagName.toUpperCase(), ownerDocument);
    this.tagName = tagName.toUpperCase();
    this.namespaceURI = namespaceURI;
  }

  get className(): string {
    return this.attributes.get("class") ?? "";
  }

  set className(value: string) {
    this.attributes.set("class", value);
  }

  get id(): string {
    return this.attributes.get("id") ?? "";
  }

  set id(value: string) {
    this.attributes.set("id", value);
  }

  get tabIndex(): number {
    const attr = this.attributes.get("tabindex");
    return attr !== undefined
      ? Number(attr)
      : this.tagName === "BUTTON"
        ? 0
        : -1;
  }

  set tabIndex(value: number) {
    this.attributes.set("tabindex", String(value));
  }

  setAttribute(name: string, value: string) {
    this.attributes.set(name, String(value));
    if (name === "disabled") this.disabled = true;
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
    if (name === "disabled") this.disabled = false;
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }

  focus() {
    const doc = this.ownerDocument;
    if (!doc || doc.activeElement === this) return;
    const prev = doc.activeElement;
    doc.activeElement = this;
    if (prev) {
      prev.dispatchEvent(
        new MiniEvent("focusout", { bubbles: true, relatedTarget: this }),
      );
      prev.dispatchEvent(
        new MiniEvent("blur", { bubbles: false, relatedTarget: this }),
      );
    }
    this.dispatchEvent(
      new MiniEvent("focusin", { bubbles: true, relatedTarget: prev }),
    );
    this.dispatchEvent(
      new MiniEvent("focus", { bubbles: false, relatedTarget: prev }),
    );
  }

  blur(nextTarget: MiniElement | null = null) {
    const doc = this.ownerDocument;
    if (!doc || doc.activeElement !== this) return;
    doc.activeElement = nextTarget ?? doc.body;
    this.dispatchEvent(
      new MiniEvent("focusout", { bubbles: true, relatedTarget: nextTarget }),
    );
    this.dispatchEvent(
      new MiniEvent("blur", { bubbles: false, relatedTarget: nextTarget }),
    );
  }

  click() {
    if (this.disabled) return;
    this.dispatchEvent(
      new MiniEvent("click", { bubbles: true, cancelable: true }),
    );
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
    this.activeElement = this.body;
    this.appendChild(this.documentElement);
    this.documentElement.appendChild(this.body);
  }

  createElement(tag: string): MiniElement {
    return new MiniElement(tag, this);
  }

  createElementNS(ns: string, tag: string): MiniElement {
    return new MiniElement(tag, this, ns);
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

class MiniWindow extends MiniEventTarget {
  document!: MiniDocument;
  HTMLElement = MiniElement;
  SVGElement = MiniElement;
  HTMLIFrameElement = class extends MiniElement {};
  Node = MiniNode;
}

function findAll(
  root: MiniNode,
  predicate: (el: MiniElement) => boolean,
): MiniElement[] {
  const result: MiniElement[] = [];
  const walk = (node: MiniNode) => {
    if (node instanceof MiniElement && predicate(node)) {
      result.push(node);
    }
    for (const child of node.childNodes) walk(child);
  };
  walk(root);
  return result;
}

function findByTestId(root: MiniNode, testId: string): MiniElement[] {
  return findAll(root, (el) => el.getAttribute("data-testid") === testId);
}

function withMiniDom(
  fn: (env: {
    window: MiniWindow;
    document: MiniDocument;
    container: MiniElement;
    outside: MiniElement;
  }) => void,
) {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevNode = globalThis.Node;
  const prevHTMLElement = globalThis.HTMLElement;
  const prevAct = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
    .IS_REACT_ACT_ENVIRONMENT;

  const win = new MiniWindow();
  const doc = new MiniDocument(win);
  win.document = doc;
  const container = doc.createElement("div");
  const outside = doc.createElement("button");
  doc.body.appendChild(container);
  doc.body.appendChild(outside);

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
  Object.defineProperty(globalThis, "Node", {
    value: MiniNode,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "HTMLElement", {
    value: MiniElement,
    configurable: true,
    writable: true,
  });
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;

  try {
    fn({ window: win, document: doc, container, outside });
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
    if (prevNode === undefined) {
      delete (globalThis as { Node?: unknown }).Node;
    } else {
      Object.defineProperty(globalThis, "Node", {
        value: prevNode,
        configurable: true,
        writable: true,
      });
    }
    if (prevHTMLElement === undefined) {
      delete (globalThis as { HTMLElement?: unknown }).HTMLElement;
    } else {
      Object.defineProperty(globalThis, "HTMLElement", {
        value: prevHTMLElement,
        configurable: true,
        writable: true,
      });
    }
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = prevAct;
  }
}

test("ElevationChartWaypoints renders single marker, uniform cluster, and mixed cluster with localized labels and zero role=status or tabindex=0", () => {
  const single = makeCluster(
    [
      makeWaypoint({
        id: "wpt-0",
        sourceIndex: 0,
        name: "Ridge Spring",
        category: "drinkingWater",
        distanceMeters: 1250,
        sampleIndex: 10,
      }),
    ],
    { pixelX: 80 },
  );

  const uniformCluster = makeCluster(
    [
      makeWaypoint({
        id: "wpt-1",
        sourceIndex: 1,
        name: "North View",
        category: "viewpoint",
        distanceMeters: 2400,
        sampleIndex: 20,
      }),
      makeWaypoint({
        id: "wpt-2",
        sourceIndex: 2,
        name: "South View",
        category: "viewpoint",
        distanceMeters: 2460,
        sampleIndex: 21,
      }),
    ],
    { pixelX: 200 },
  );

  const mixedCluster = makeCluster(
    [
      makeWaypoint({
        id: "wpt-3",
        sourceIndex: 3,
        name: "",
        category: "shelter",
        distanceMeters: 4000,
        sampleIndex: 40,
      }),
      makeWaypoint({
        id: "wpt-4",
        sourceIndex: 4,
        name: "Trail Summit",
        category: "summit",
        distanceMeters: 4020,
        sampleIndex: 41,
      }),
      makeWaypoint({
        id: "wpt-5",
        sourceIndex: 5,
        name: "Parking Lot",
        category: "parking",
        distanceMeters: 4040,
        sampleIndex: 42,
      }),
    ],
    { pixelX: 350 },
  );

  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
      <ElevationChartWaypoints
        clusters={[single, uniformCluster, mixedCluster]}
        plotArea={{ x: 72, width: 600 }}
        locale="en"
      />
    </NextIntlClientProvider>,
  );

  // Strip landmark + no E2E-breaking role="status" or tabindex="0".
  assert.match(html, /data-testid="elevation-waypoint-strip"/);
  assert.ok(
    html.includes(`aria-label="${enMessages.Tracks.analytics.waypointsStrip}"`),
  );
  assert.doesNotMatch(html, /role="status"/);
  assert.doesNotMatch(html, /tabindex="0"/);

  // Positioning: 72 + 80 = 152px, 72 + 200 = 272px, 72 + 350 = 422px.
  assert.ok(html.includes("left:152px"));
  assert.ok(html.includes("left:272px"));
  assert.ok(html.includes("left:422px"));

  // Single marker: drinkingWater icon, no count badge.
  assert.ok(html.includes('data-waypoint-count="1"'));
  assert.ok(html.includes('data-waypoint-category="drinkingWater"'));
  assert.ok(html.includes('data-poi-category="drinkingWater"'));
  assert.ok(
    html.includes(
      `Ridge Spring, ${enMessages.Tracks.map.categories.drinkingWater}, ${formatTrackDistance(1250, "en")}`,
    ),
  );

  // Uniform cluster: viewpoint icon + count badge 2.
  assert.ok(html.includes('data-waypoint-count="2"'));
  assert.ok(html.includes('data-waypoint-category="viewpoint"'));
  assert.ok(html.includes('data-poi-category="viewpoint"'));
  assert.ok(html.includes(">2</span>"));

  // Mixed cluster: generic icon + count badge 3 + fallback name "Waypoint".
  assert.ok(html.includes('data-waypoint-count="3"'));
  assert.ok(html.includes('data-waypoint-category="generic"'));
  assert.ok(html.includes('data-poi-category="generic"'));
  assert.ok(html.includes(">3</span>"));
  assert.ok(
    html.includes(
      `3 waypoints, ${enMessages.Tracks.map.categories.generic}, ${enMessages.Tracks.map.waypoint}, ${formatTrackDistance(4020, "en")}`,
    ),
  );

  // Spanish localization check.
  const esHtml = renderToStaticMarkup(
    <NextIntlClientProvider locale="es" timeZone="UTC" messages={esMessages}>
      <ElevationChartWaypoints
        clusters={[single]}
        plotArea={{ x: 72, width: 600 }}
        locale="es"
      />
    </NextIntlClientProvider>,
  );
  assert.ok(esHtml.includes(esMessages.Tracks.analytics.waypointsStrip));
  assert.ok(esHtml.includes(esMessages.Tracks.map.categories.drinkingWater));
});

test("hover and focus open preview details without stealing focus, sync highlight, and clear on leave/blur", () => {
  withMiniDom(({ container, document }) => {
    const captured: { store: TrackHighlightStore | null } = { store: null };
    const activeClusters: Array<string | null> = [];

    function StoreCapture() {
      captured.store = useTrackHighlightStore();
      return null;
    }

    const clusters = [
      makeCluster(
        [
          makeWaypoint({
            id: "wpt-0",
            name: "Water Tap",
            description: "Year-round tap",
            category: "drinkingWater",
            distanceMeters: 850,
            sampleIndex: 7,
            elevationMeters: 512.4,
          }),
        ],
        { pixelX: 100 },
      ),
      makeCluster(
        [
          makeWaypoint({
            id: "wpt-1",
            sourceIndex: 1,
            name: "High Pass",
            description: "",
            category: "summit",
            distanceMeters: 3200,
            sampleIndex: 25,
            elevationMeters: null,
          }),
        ],
        { pixelX: 300 },
      ),
    ];

    const root = createRoot(container as unknown as HTMLElement);
    act(() => {
      root.render(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={enMessages}
        >
          <TrackHighlightProvider>
            <StoreCapture />
            <ElevationChartWaypoints
              clusters={clusters}
              plotArea={{ x: 72, width: 600 }}
              locale="en"
              onActiveClusterChange={(id) => activeClusters.push(id)}
            />
          </TrackHighlightProvider>
        </NextIntlClientProvider>,
      );
    });

    const store = captured.store;
    assert.ok(store);
    assert.equal(store.getSnapshot(), null);
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      0,
    );

    const markers = findByTestId(container, "elevation-waypoint-marker");
    assert.equal(markers.length, 2);

    // Hovering first marker opens preview and syncs highlight to sampleIndex 7.
    act(() => {
      markers[0].dispatchEvent(new MiniEvent("mouseover", { bubbles: true }));
    });
    const popoversAfterHover = findByTestId(
      container,
      "elevation-waypoint-popover",
    );
    assert.equal(popoversAfterHover.length, 1);
    assert.equal(popoversAfterHover[0].getAttribute("data-pinned"), "false");
    assert.ok(popoversAfterHover[0].textContent.includes("Water Tap"));
    assert.ok(
      popoversAfterHover[0].textContent.includes(
        enMessages.Tracks.map.categories.drinkingWater,
      ),
    );
    assert.ok(
      popoversAfterHover[0].textContent.includes(
        formatTrackDistance(850, "en"),
      ),
    );
    assert.ok(
      popoversAfterHover[0].textContent.includes(
        formatTrackElevation(512.4, "en"),
      ),
    );
    assert.ok(popoversAfterHover[0].textContent.includes("Year-round tap"));
    assert.equal(store.getSnapshot(), 7);
    assert.equal(activeClusters.at(-1), "wpt-0");

    // Moving pointer from marker into popover keeps popover open and highlight active.
    act(() => {
      markers[0].dispatchEvent(
        new MiniEvent("mouseout", {
          bubbles: true,
          relatedTarget: popoversAfterHover[0],
        }),
      );
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      1,
    );
    assert.equal(store.getSnapshot(), 7);

    // Leaving both marker and popover closes preview and clears highlight.
    act(() => {
      popoversAfterHover[0].dispatchEvent(
        new MiniEvent("mouseout", {
          bubbles: true,
          relatedTarget: document.body,
        }),
      );
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);
    assert.equal(activeClusters.at(-1), null);

    // Keyboard focusing second marker opens preview WITHOUT stealing focus from button.
    act(() => {
      markers[1].focus();
    });
    assert.equal(document.activeElement, markers[1]);
    const focusedPopover = findByTestId(
      container,
      "elevation-waypoint-popover",
    );
    assert.equal(focusedPopover.length, 1);
    assert.ok(focusedPopover[0].textContent.includes("High Pass"));
    assert.ok(
      focusedPopover[0].textContent.includes(
        enMessages.Tracks.analytics.missingValue,
      ),
    );
    assert.equal(store.getSnapshot(), 25);

    // Blurring out closes preview and clears highlight.
    act(() => {
      markers[1].blur(null);
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    act(() => {
      root.unmount();
    });
  });
});

test("click pins details, protects against hover override, and supports toggle, close button, Escape, and outside click dismissal with focus restoration", () => {
  withMiniDom(({ container, document, window, outside }) => {
    const captured: { store: TrackHighlightStore | null } = { store: null };
    function StoreCapture() {
      captured.store = useTrackHighlightStore();
      return null;
    }

    const clusters = [
      makeCluster(
        [
          makeWaypoint({
            id: "wpt-0",
            name: "First Hut",
            category: "shelter",
            distanceMeters: 500,
            sampleIndex: 5,
          }),
        ],
        { pixelX: 100 },
      ),
      makeCluster(
        [
          makeWaypoint({
            id: "wpt-1",
            sourceIndex: 1,
            name: "Second Hut",
            category: "shelter",
            distanceMeters: 2500,
            sampleIndex: 18,
          }),
        ],
        { pixelX: 300 },
      ),
    ];

    const root = createRoot(container as unknown as HTMLElement);
    act(() => {
      root.render(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={enMessages}
        >
          <TrackHighlightProvider>
            <StoreCapture />
            <ElevationChartWaypoints
              clusters={clusters}
              plotArea={{ x: 72, width: 600 }}
              locale="en"
            />
          </TrackHighlightProvider>
        </NextIntlClientProvider>,
      );
    });

    const store = captured.store!;
    const markers = findByTestId(container, "elevation-waypoint-marker");

    // Click pins marker 0.
    act(() => {
      markers[0].click();
    });
    let popover = findByTestId(container, "elevation-waypoint-popover")[0];
    assert.ok(popover);
    assert.equal(popover.getAttribute("data-pinned"), "true");
    assert.equal(markers[0].getAttribute("aria-expanded"), "true");
    assert.equal(store.getSnapshot(), 5);

    // Close button is keyboard-tabbable when pinned (no tabindex="-1").
    const closeButton = findAll(
      popover,
      (el) =>
        el.tagName === "BUTTON" &&
        el.getAttribute("aria-label") === enMessages.Tracks.map.closeWaypoints,
    )[0];
    assert.ok(closeButton);
    assert.notEqual(closeButton.getAttribute("tabindex"), "-1");

    // Hovering marker 1 while marker 0 is pinned does NOT override pinned popover.
    act(() => {
      markers[1].dispatchEvent(new MiniEvent("mouseover", { bubbles: true }));
    });
    popover = findByTestId(container, "elevation-waypoint-popover")[0];
    assert.ok(popover.textContent.includes("First Hut"));
    assert.equal(store.getSnapshot(), 5);

    // Clicking marker 1 switches the pinned popover to marker 1.
    act(() => {
      markers[1].click();
    });
    popover = findByTestId(container, "elevation-waypoint-popover")[0];
    assert.ok(popover.textContent.includes("Second Hut"));
    assert.equal(store.getSnapshot(), 18);

    // Clicking marker 1 again toggles it closed and clears highlight.
    act(() => {
      markers[1].click();
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    // Pin marker 0, focus inside popover, then click Close button -> dismisses and restores focus to marker 0 without reopening.
    act(() => {
      markers[0].click();
    });
    const pinnedClose = findAll(
      findByTestId(container, "elevation-waypoint-popover")[0],
      (el) =>
        el.tagName === "BUTTON" &&
        el.getAttribute("aria-label") === enMessages.Tracks.map.closeWaypoints,
    )[0];
    act(() => {
      pinnedClose.focus();
      pinnedClose.click();
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);
    assert.equal(document.activeElement, markers[0]);

    // Pin marker 1, move focus to close button, press Escape -> dismisses, clears highlight, restores focus to marker 1 without reopening.
    act(() => {
      markers[1].click();
    });
    const closeBtn2 = findAll(
      findByTestId(container, "elevation-waypoint-popover")[0],
      (el) =>
        el.tagName === "BUTTON" &&
        el.getAttribute("aria-label") === enMessages.Tracks.map.closeWaypoints,
    )[0];
    act(() => {
      closeBtn2.focus();
      window.dispatchEvent(
        new MiniEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key: "Escape",
        }),
      );
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);
    assert.equal(document.activeElement, markers[1]);

    // Pin marker 0, then click outside -> dismisses and clears highlight.
    act(() => {
      markers[0].click();
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      1,
    );
    act(() => {
      outside.dispatchEvent(new MiniEvent("click", { bubbles: true }));
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    act(() => {
      root.unmount();
    });
  });
});

test("waypoint name and description render strictly as plain React text without HTML injection", () => {
  withMiniDom(({ container }) => {
    const xssPayload =
      '<img src="https://evil.example/pixel.png" onerror="alert(1)"><script>window.__xss=1</script>';
    const cluster = makeCluster([
      makeWaypoint({
        name: `<b>${xssPayload}</b>`,
        description: xssPayload,
      }),
    ]);

    const root = createRoot(container as unknown as HTMLElement);
    act(() => {
      root.render(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={enMessages}
        >
          <ElevationChartWaypoints
            clusters={[cluster]}
            plotArea={{ x: 72, width: 600 }}
            locale="en"
          />
        </NextIntlClientProvider>,
      );
    });

    const marker = findByTestId(container, "elevation-waypoint-marker")[0];
    act(() => {
      marker.click();
    });

    const popover = findByTestId(container, "elevation-waypoint-popover")[0];
    assert.ok(popover);
    assert.ok(popover.textContent.includes(xssPayload));
    assert.equal(
      findAll(popover, (el) => el.tagName === "IMG" || el.tagName === "SCRIPT")
        .length,
      0,
    );

    act(() => {
      root.unmount();
    });
  });
});

test("cluster members sync individual sampleIndex on hover/focus and paginate cleanly at 50 items", () => {
  withMiniDom(({ container }) => {
    const captured: { store: TrackHighlightStore | null } = { store: null };
    function StoreCapture() {
      captured.store = useTrackHighlightStore();
      return null;
    }

    assert.equal(WAYPOINT_POPUP_PAGE_SIZE, 50);
    const total = 65;
    const waypoints = Array.from({ length: total }, (_, index) =>
      makeWaypoint({
        id: `wpt-${index}`,
        sourceIndex: index,
        name: `Point ${index + 1}`,
        category: index % 2 === 0 ? "viewpoint" : "drinkingWater",
        distanceMeters: 1000 + index,
        sampleIndex: 100 + index,
        elevationMeters: 500 + index,
      }),
    );
    const cluster = makeCluster(waypoints, { pixelX: 250 });

    const root = createRoot(container as unknown as HTMLElement);
    act(() => {
      root.render(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={enMessages}
        >
          <TrackHighlightProvider>
            <StoreCapture />
            <ElevationChartWaypoints
              clusters={[cluster]}
              plotArea={{ x: 72, width: 600 }}
              locale="en"
            />
          </TrackHighlightProvider>
        </NextIntlClientProvider>,
      );
    });

    const store = captured.store!;
    const marker = findByTestId(container, "elevation-waypoint-marker")[0];

    act(() => {
      marker.click();
    });
    assert.equal(store.getSnapshot(), 100);

    let popover = findByTestId(container, "elevation-waypoint-popover")[0];
    let members = findByTestId(popover, "elevation-waypoint-member");
    assert.equal(members.length, 50);
    assert.ok(popover.textContent.includes("65 waypoints"));
    assert.ok(popover.textContent.includes("1–50 of 65"));

    // Hovering member index 2 highlights sampleIndex 102; leaving returns to cluster sampleIndex 100.
    act(() => {
      members[2].dispatchEvent(new MiniEvent("mouseover", { bubbles: true }));
    });
    assert.equal(store.getSnapshot(), 102);

    act(() => {
      members[2].dispatchEvent(
        new MiniEvent("mouseout", { bubbles: true, relatedTarget: popover }),
      );
    });
    assert.equal(store.getSnapshot(), 100);

    // Focusing member index 4 highlights sampleIndex 104; blurring returns to 100.
    act(() => {
      members[4].focus();
    });
    assert.equal(store.getSnapshot(), 104);
    act(() => {
      members[4].blur(popover);
    });
    assert.equal(store.getSnapshot(), 100);

    // Pagination: Previous disabled on page 1, Next moves to page 2 (51-65 of 65).
    const prevButton = findAll(
      popover,
      (el) =>
        el.tagName === "BUTTON" &&
        el.textContent === enMessages.Tracks.map.previousWaypoints,
    )[0];
    const nextButton = findAll(
      popover,
      (el) =>
        el.tagName === "BUTTON" &&
        el.textContent === enMessages.Tracks.map.nextWaypoints,
    )[0];
    assert.ok(prevButton && nextButton);
    assert.equal(prevButton.disabled, true);
    assert.equal(nextButton.disabled, false);

    act(() => {
      nextButton.click();
    });

    popover = findByTestId(container, "elevation-waypoint-popover")[0];
    members = findByTestId(popover, "elevation-waypoint-member");
    assert.equal(members.length, 15);
    assert.ok(popover.textContent.includes("51–65 of 65"));
    assert.ok(members[0].textContent.includes("Point 51"));
    assert.ok(members[14].textContent.includes("Point 65"));

    const nextAfterPage2 = findAll(
      popover,
      (el) =>
        el.tagName === "BUTTON" &&
        el.textContent === enMessages.Tracks.map.nextWaypoints,
    )[0];
    assert.equal(nextAfterPage2.disabled, true);

    act(() => {
      root.unmount();
    });
  });
});

test("section change and Activity hide clear pinned details and map highlight", () => {
  withMiniDom(({ container }) => {
    const captured: { store: TrackHighlightStore | null } = { store: null };
    function StoreCapture() {
      captured.store = useTrackHighlightStore();
      return null;
    }

    const section0Clusters = [
      makeCluster([
        makeWaypoint({
          id: "wpt-0",
          name: "Section 0 Point",
          sampleIndex: 8,
        }),
      ]),
    ];
    const section1Clusters = [
      makeCluster([
        makeWaypoint({
          id: "wpt-1",
          sourceIndex: 1,
          name: "Section 1 Point",
          sampleIndex: 90,
        }),
      ]),
    ];

    const root = createRoot(container as unknown as HTMLElement);
    act(() => {
      root.render(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={enMessages}
        >
          <Activity mode="visible">
            <TrackHighlightProvider>
              <StoreCapture />
              <ElevationChartWaypoints
                key={0}
                clusters={section0Clusters}
                plotArea={{ x: 72, width: 600 }}
                locale="en"
              />
            </TrackHighlightProvider>
          </Activity>
        </NextIntlClientProvider>,
      );
    });

    const store = captured.store!;
    act(() => {
      findByTestId(container, "elevation-waypoint-marker")[0].click();
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      1,
    );
    assert.equal(store.getSnapshot(), 8);

    // Switching section key remounts strip clean and clears highlight.
    act(() => {
      root.render(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={enMessages}
        >
          <Activity mode="visible">
            <TrackHighlightProvider>
              <StoreCapture />
              <ElevationChartWaypoints
                key={1}
                clusters={section1Clusters}
                plotArea={{ x: 72, width: 600 }}
                locale="en"
              />
            </TrackHighlightProvider>
          </Activity>
        </NextIntlClientProvider>,
      );
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    // Pin section 1 marker, then hide Activity -> clears highlight and pinned state.
    act(() => {
      findByTestId(container, "elevation-waypoint-marker")[0].click();
    });
    assert.equal(store.getSnapshot(), 90);

    act(() => {
      root.render(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={enMessages}
        >
          <Activity mode="hidden">
            <TrackHighlightProvider>
              <StoreCapture />
              <ElevationChartWaypoints
                key={1}
                clusters={section1Clusters}
                plotArea={{ x: 72, width: 600 }}
                locale="en"
              />
            </TrackHighlightProvider>
          </Activity>
        </NextIntlClientProvider>,
      );
    });
    assert.equal(store.getSnapshot(), null);

    // Restoring Activity visibility does NOT reopen stale pinned popover.
    act(() => {
      root.render(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={enMessages}
        >
          <Activity mode="visible">
            <TrackHighlightProvider>
              <StoreCapture />
              <ElevationChartWaypoints
                key={1}
                clusters={section1Clusters}
                plotArea={{ x: 72, width: 600 }}
                locale="en"
              />
            </TrackHighlightProvider>
          </Activity>
        </NextIntlClientProvider>,
      );
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    act(() => {
      root.unmount();
    });
  });
});

test("createElevationHighlightCoordinator coordinates waypoint highlight and curve hover handoff without races", () => {
  const history: Array<number | null> = [];
  const coordinator = createElevationHighlightCoordinator((next) => {
    history.push(next);
  });

  // Curve hover works normally when no waypoint is active.
  coordinator.setCurveSample(10);
  assert.deepEqual(history, [10]);

  // Waypoint hover takes precedence over curve hover.
  coordinator.setWaypointSample(42);
  assert.deepEqual(history, [10, 42]);

  // Curve moving while waypoint is active updates internal curve sample without clobbering waypoint.
  coordinator.setCurveSample(14);
  assert.deepEqual(history, [10, 42]);

  // Leaving waypoint hands highlight immediately back to the active curve sample.
  coordinator.setWaypointSample(null);
  assert.deepEqual(history, [10, 42, 14]);

  // Clearing curve sample clears highlight when no waypoint is active.
  coordinator.clearCurveSample();
  assert.deepEqual(history, [10, 42, 14, null]);

  // Clearing curve sample while waypoint IS active preserves waypoint highlight.
  coordinator.setWaypointSample(99);
  coordinator.clearCurveSample();
  assert.deepEqual(history, [10, 42, 14, null, 99]);

  // Leaving waypoint when curve is inactive clears to null.
  coordinator.setWaypointSample(null);
  assert.deepEqual(history, [10, 42, 14, null, 99, null]);

  // clearAll resets both sources to null.
  coordinator.setCurveSample(5);
  coordinator.setWaypointSample(6);
  coordinator.clearAll();
  assert.deepEqual(history, [10, 42, 14, null, 99, null, 5, 6, null]);
});

test("keyboard Tab transitions cleanly between markers and Escape dismisses preview without reopening", () => {
  withMiniDom(({ container, document, window }) => {
    const captured: { store: TrackHighlightStore | null } = { store: null };
    function StoreCapture() {
      captured.store = useTrackHighlightStore();
      return null;
    }

    const clusters = [
      makeCluster(
        [
          makeWaypoint({
            id: "wpt-0",
            name: "Marker A",
            sampleIndex: 3,
          }),
        ],
        { pixelX: 80 },
      ),
      makeCluster(
        [
          makeWaypoint({
            id: "wpt-1",
            sourceIndex: 1,
            name: "Marker B",
            sampleIndex: 17,
          }),
        ],
        { pixelX: 240 },
      ),
    ];

    const root = createRoot(container as unknown as HTMLElement);
    act(() => {
      root.render(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={enMessages}
        >
          <TrackHighlightProvider>
            <StoreCapture />
            <ElevationChartWaypoints
              clusters={clusters}
              plotArea={{ x: 72, width: 600 }}
              locale="en"
            />
          </TrackHighlightProvider>
        </NextIntlClientProvider>,
      );
    });

    const store = captured.store!;
    const markers = findByTestId(container, "elevation-waypoint-marker");

    // Tab to Marker A -> preview opens and highlights sample 3.
    act(() => {
      markers[0].focus();
    });
    assert.equal(document.activeElement, markers[0]);
    assert.ok(
      findByTestId(
        container,
        "elevation-waypoint-popover",
      )[0].textContent.includes("Marker A"),
    );
    assert.equal(store.getSnapshot(), 3);

    // Tab directly to Marker B -> preview switches smoothly to Marker B and highlights sample 17.
    act(() => {
      markers[1].focus();
    });
    assert.equal(document.activeElement, markers[1]);
    assert.ok(
      findByTestId(
        container,
        "elevation-waypoint-popover",
      )[0].textContent.includes("Marker B"),
    );
    assert.equal(store.getSnapshot(), 17);

    // Press Escape while preview is open -> dismisses preview, clears highlight, keeps focus on Marker B.
    act(() => {
      window.dispatchEvent(
        new MiniEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key: "Escape",
        }),
      );
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);
    assert.equal(document.activeElement, markers[1]);

    // Pin Marker A, then Tab directly to Marker B -> unpins Marker A and opens Marker B preview.
    act(() => {
      markers[0].focus();
      markers[0].click();
    });
    assert.equal(
      findByTestId(container, "elevation-waypoint-popover")[0].getAttribute(
        "data-pinned",
      ),
      "true",
    );
    act(() => {
      markers[1].focus();
    });
    const popoverAfterTab = findByTestId(
      container,
      "elevation-waypoint-popover",
    )[0];
    assert.equal(popoverAfterTab.getAttribute("data-pinned"), "false");
    assert.ok(popoverAfterTab.textContent.includes("Marker B"));
    assert.equal(store.getSnapshot(), 17);

    act(() => {
      root.unmount();
    });
  });
});

test("TrackChartsRenderer renders elevation and speed charts cleanly inside TrackHighlightProvider without leaking waypoints to speed chart", async () => {
  const { TrackChartsRenderer } =
    await import("@/components/track-charts-renderer");

  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages}>
      <TrackHighlightProvider>
        <TrackChartsRenderer
          locale="en"
          charts={[
            {
              key: "elevation",
              name: enMessages.Tracks.analytics.elevationChart,
              unavailable:
                enMessages.Tracks.analytics.elevationChartUnavailable,
              sectionUnavailable:
                enMessages.Tracks.analytics.sectionUnavailable,
              missingValue: enMessages.Tracks.analytics.missingValue,
              distanceAxis: enMessages.Tracks.analytics.distanceAxis,
              distanceUnit: "km",
              valueAxis: enMessages.Tracks.analytics.elevationAxis,
              unit: "m",
              color: "var(--chart-elevation)",
              points: [
                { distanceMeters: 0, value: 100, sampleIndex: 0 },
                { distanceMeters: 1000, value: 250, sampleIndex: 1 },
              ],
              boundaries: [],
              boundaryLabel: enMessages.Tracks.analytics.boundaryLabel,
              boundaryExplanation:
                enMessages.Tracks.analytics.boundaryExplanation,
              downsampled: false,
              downsampledNotice: enMessages.Tracks.analytics.downsampled,
              previous: enMessages.Tracks.analytics.previousSection,
              next: enMessages.Tracks.analytics.nextSection,
              paginationLabel: enMessages.Tracks.analytics.elevationPagination,
              notice: null,
              helpLabel: enMessages.Tracks.analytics.help,
              help: [
                enMessages.Tracks.analytics.elevationMapHint,
                enMessages.Tracks.analytics.elevationWaypointsHint,
              ],
            },
            {
              key: "speed",
              name: enMessages.Tracks.analytics.speedChart,
              unavailable: enMessages.Tracks.analytics.speedChartUnavailable,
              sectionUnavailable:
                enMessages.Tracks.analytics.sectionUnavailable,
              missingValue: enMessages.Tracks.analytics.missingValue,
              distanceAxis: enMessages.Tracks.analytics.distanceAxis,
              distanceUnit: "km",
              valueAxis: enMessages.Tracks.analytics.speedAxis,
              unit: "km/h",
              color: "var(--chart-speed)",
              points: [
                { distanceMeters: 0, value: 10 },
                { distanceMeters: 1000, value: 12 },
              ],
              boundaries: [],
              boundaryLabel: enMessages.Tracks.analytics.boundaryLabel,
              boundaryExplanation:
                enMessages.Tracks.analytics.boundaryExplanation,
              downsampled: false,
              downsampledNotice: enMessages.Tracks.analytics.downsampled,
              previous: enMessages.Tracks.analytics.previousSection,
              next: enMessages.Tracks.analytics.nextSection,
              paginationLabel: enMessages.Tracks.analytics.speedPagination,
              notice: null,
              helpLabel: enMessages.Tracks.analytics.help,
              help: [enMessages.Tracks.analytics.speedHint],
            },
          ]}
        />
      </TrackHighlightProvider>
    </NextIntlClientProvider>,
  );

  // Elevation chart includes elevationWaypointsHint; neither chart has SSR waypoint strip.
  assert.ok(html.includes(enMessages.Tracks.analytics.elevationWaypointsHint));
  assert.doesNotMatch(html, /data-testid="elevation-waypoint-strip"/);
  assert.doesNotMatch(html, /elevation-waypoint-guide/);
});
