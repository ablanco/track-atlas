import assert from "node:assert/strict";
import { before, test } from "node:test";
import { Activity, act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "@/messages/en.json";
import esMessages from "@/messages/es.json";
import {
  createElevationHighlightCoordinator,
  TrackHighlightProvider,
  useTrackHighlightStore,
  type TrackHighlightStore,
} from "@/components/track-highlight-context";
import type { ElevationChartWaypoints as ElevationChartWaypointsComponent } from "@/components/elevation-chart-waypoints";
import type {
  ChartWaypointCluster,
  ProjectedChartWaypoint,
} from "@/tracks/chart-waypoints";
import { formatTrackDistance, formatTrackElevation } from "@/tracks/format";
import {
  findAll,
  findByTestId,
  MiniEvent,
  withMiniDom,
} from "../helpers/mini-dom";

let ElevationChartWaypoints: typeof ElevationChartWaypointsComponent;
let WAYPOINT_POPUP_PAGE_SIZE: number;

// Load Base UI components while document is defined so @base-ui/utils/useIsoLayoutEffect
// binds to React.useLayoutEffect instead of its SSR noop fallback.
before(async () => {
  await withMiniDom(async () => {
    ({ ElevationChartWaypoints } =
      await import("@/components/elevation-chart-waypoints"));
    ({ WAYPOINT_POPUP_PAGE_SIZE } =
      await import("@/components/waypoint-pages"));
  });
});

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

test("ElevationChartWaypoints renders single marker, uniform cluster, and mixed cluster with localized labels, Base UI popover triggers, and zero role=status", () => {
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

  // Strip landmark + Base UI PopoverTrigger + no E2E-breaking role="status".
  assert.match(html, /data-testid="elevation-waypoint-strip"/);
  assert.match(html, /data-slot="popover-trigger"/);
  assert.ok(
    html.includes(`aria-label="${enMessages.Tracks.analytics.waypointsStrip}"`),
  );
  assert.doesNotMatch(html, /role="status"/);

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

function hoverEnter(element: { dispatchEvent: (event: MiniEvent) => boolean }) {
  element.dispatchEvent(
    new MiniEvent("pointerover", { bubbles: true, pointerType: "mouse" }),
  );
  element.dispatchEvent(new MiniEvent("mouseenter", { bubbles: false }));
  element.dispatchEvent(new MiniEvent("mouseover", { bubbles: true }));
}

function hoverLeave(
  element: { dispatchEvent: (event: MiniEvent) => boolean },
  relatedTarget: unknown,
) {
  element.dispatchEvent(
    new MiniEvent("mouseleave", { bubbles: false, relatedTarget }),
  );
  element.dispatchEvent(
    new MiniEvent("mouseout", { bubbles: true, relatedTarget }),
  );
}

test("hover and focus open preview details without stealing focus, sync highlight, and clear on leave/blur", async () => {
  await withMiniDom(async ({ container, document }) => {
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
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );

    const markers = findByTestId(container, "elevation-waypoint-marker");
    assert.equal(markers.length, 2);

    // Hovering first marker opens preview and syncs highlight to sampleIndex 7.
    act(() => {
      hoverEnter(markers[0]);
    });
    const popoversAfterHover = findByTestId(
      document.body,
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
      hoverLeave(markers[0], popoversAfterHover[0]);
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      1,
    );
    assert.equal(store.getSnapshot(), 7);

    // Leaving both marker and popover closes preview and clears highlight.
    act(() => {
      hoverLeave(popoversAfterHover[0], document.body);
      document.dispatchEvent(
        new MiniEvent("mousemove", {
          bubbles: true,
          clientX: 900,
          clientY: 700,
        }),
      );
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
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
      document.body,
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
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
  });
});

test("click pins details, protects against hover override, and supports toggle, close button, Escape, and outside click dismissal with focus restoration", async () => {
  await withMiniDom(async ({ container, document, outside }) => {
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
    let popover = findByTestId(document.body, "elevation-waypoint-popover")[0];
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
      hoverEnter(markers[1]);
    });
    popover = findByTestId(document.body, "elevation-waypoint-popover")[0];
    assert.ok(popover.textContent.includes("First Hut"));
    assert.equal(store.getSnapshot(), 5);

    // Clicking marker 1 switches the pinned popover to marker 1.
    act(() => {
      markers[1].click();
    });
    popover = findByTestId(document.body, "elevation-waypoint-popover")[0];
    assert.ok(popover.textContent.includes("Second Hut"));
    assert.equal(store.getSnapshot(), 18);

    // Clicking marker 1 again toggles it closed and clears highlight.
    act(() => {
      markers[1].click();
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    // Pin marker 0, focus inside popover, then click Close button -> dismisses and restores focus to marker 0 without reopening.
    act(() => {
      markers[0].click();
    });
    const pinnedClose = findAll(
      findByTestId(document.body, "elevation-waypoint-popover")[0],
      (el) =>
        el.tagName === "BUTTON" &&
        el.getAttribute("aria-label") === enMessages.Tracks.map.closeWaypoints,
    )[0];
    await act(async () => {
      pinnedClose.focus();
      pinnedClose.click();
      await Promise.resolve();
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);
    assert.equal(document.activeElement, markers[0]);

    // Pin marker 1, move focus to close button, press Escape -> dismisses, clears highlight, restores focus to marker 1 without reopening.
    act(() => {
      markers[1].click();
    });
    const closeBtn2 = findAll(
      findByTestId(document.body, "elevation-waypoint-popover")[0],
      (el) =>
        el.tagName === "BUTTON" &&
        el.getAttribute("aria-label") === enMessages.Tracks.map.closeWaypoints,
    )[0];
    await act(async () => {
      closeBtn2.focus();
      closeBtn2.dispatchEvent(
        new MiniEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key: "Escape",
        }),
      );
      await Promise.resolve();
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);
    assert.equal(document.activeElement, markers[1]);

    // Pin marker 0, then click outside -> dismisses and clears highlight.
    act(() => {
      markers[0].click();
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      1,
    );
    act(() => {
      outside.click();
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
  });
});

test("waypoint name and description render strictly as plain React text without HTML injection", async () => {
  await withMiniDom(async ({ container, document }) => {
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

    const popover = findByTestId(
      document.body,
      "elevation-waypoint-popover",
    )[0];
    assert.ok(popover);
    assert.ok(popover.textContent.includes(xssPayload));
    assert.equal(
      findAll(popover, (el) => el.tagName === "IMG" || el.tagName === "SCRIPT")
        .length,
      0,
    );

    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
  });
});

test("cluster members sync individual sampleIndex on hover/focus/click without mouseleave regression and paginate cleanly at 50 items", async () => {
  await withMiniDom(async ({ container, document }) => {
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

    let popover = findByTestId(document.body, "elevation-waypoint-popover")[0];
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

    // Clicking member index 2 pins selection at sampleIndex 102 even after pointer leaves (Spec Bug #1).
    act(() => {
      members[2].dispatchEvent(new MiniEvent("mouseover", { bubbles: true }));
      members[2].click();
      members[2].dispatchEvent(
        new MiniEvent("mouseout", { bubbles: true, relatedTarget: popover }),
      );
    });
    assert.equal(store.getSnapshot(), 102);

    // Transiently hovering another member previews its sampleIndex, then restores clicked selection 102.
    act(() => {
      members[3].dispatchEvent(new MiniEvent("mouseover", { bubbles: true }));
    });
    assert.equal(store.getSnapshot(), 103);
    act(() => {
      members[3].dispatchEvent(
        new MiniEvent("mouseout", { bubbles: true, relatedTarget: popover }),
      );
    });
    assert.equal(store.getSnapshot(), 102);

    // Focusing member index 4 highlights sampleIndex 104; blurring returns to clicked selection 102.
    act(() => {
      members[4].focus();
    });
    assert.equal(store.getSnapshot(), 104);
    act(() => {
      members[4].blur(popover);
    });
    assert.equal(store.getSnapshot(), 102);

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

    popover = findByTestId(document.body, "elevation-waypoint-popover")[0];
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

    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
  });
});

test("section change and Activity hide clear pinned details and map highlight", async () => {
  await withMiniDom(async ({ container, document }) => {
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
      findByTestId(document.body, "elevation-waypoint-popover").length,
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
      findByTestId(document.body, "elevation-waypoint-popover").length,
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
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    await act(async () => {
      root.unmount();
      await Promise.resolve();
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

test("keyboard Tab transitions cleanly between markers and Escape dismisses preview without reopening", async () => {
  await withMiniDom(async ({ container, document, outside }) => {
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
        document.body,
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
        document.body,
        "elevation-waypoint-popover",
      )[0].textContent.includes("Marker B"),
    );
    assert.equal(store.getSnapshot(), 17);

    // Press Escape while focus preview is open -> dismisses preview, clears highlight, keeps focus on Marker B.
    await act(async () => {
      markers[1].dispatchEvent(
        new MiniEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key: "Escape",
        }),
      );
      await Promise.resolve();
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);
    assert.equal(document.activeElement, markers[1]);

    // Pressing Escape during mouse-hover preview does NOT steal focus from an unrelated focused element (Spec Bug #2).
    act(() => {
      outside.focus();
      hoverEnter(markers[0]);
    });
    assert.equal(document.activeElement, outside);
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      1,
    );
    await act(async () => {
      outside.dispatchEvent(
        new MiniEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key: "Escape",
        }),
      );
      await Promise.resolve();
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);
    assert.equal(document.activeElement, outside);

    // Pin Marker A, then Tab directly to Marker B -> unpins Marker A and opens Marker B preview.
    act(() => {
      markers[0].focus();
      markers[0].click();
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover")[0].getAttribute(
        "data-pinned",
      ),
      "true",
    );
    act(() => {
      markers[1].focus();
    });
    const popoverAfterTab = findByTestId(
      document.body,
      "elevation-waypoint-popover",
    )[0];
    assert.equal(popoverAfterTab.getAttribute("data-pinned"), "false");
    assert.ok(popoverAfterTab.textContent.includes("Marker B"));
    assert.equal(store.getSnapshot(), 17);

    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
  });
});

test("re-clustering clears stale pinned and preview cluster IDs so resizing back never reopens spontaneously", async () => {
  await withMiniDom(async ({ container, document }) => {
    const captured: { store: TrackHighlightStore | null } = { store: null };
    function StoreCapture() {
      captured.store = useTrackHighlightStore();
      return null;
    }

    const w0 = makeWaypoint({ id: "wpt-0", name: "Alpha", sampleIndex: 4 });
    const w1 = makeWaypoint({
      id: "wpt-1",
      sourceIndex: 1,
      name: "Beta",
      sampleIndex: 14,
    });
    const wideClusters = [
      makeCluster([w0], { pixelX: 80 }),
      makeCluster([w1], { pixelX: 200 }),
    ];
    const narrowClusters = [makeCluster([w0, w1], { pixelX: 120 })];

    const renderWith = (
      root: ReturnType<typeof createRoot>,
      clusters: readonly ChartWaypointCluster[],
    ) => {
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
    };

    const root = createRoot(container as unknown as HTMLElement);
    renderWith(root, wideClusters);

    const store = captured.store!;
    act(() => {
      findByTestId(container, "elevation-waypoint-marker")[0].click();
    });
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      1,
    );
    assert.equal(store.getSnapshot(), 4);

    // Narrow viewport merges wpt-0 and wpt-1 into a new cluster ID -> closes popover and clears highlight.
    renderWith(root, narrowClusters);
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    // Widening back restores wpt-0 ID -> must NOT spontaneously reopen the previously pinned popover (Spec Bug #3).
    renderWith(root, wideClusters);
    assert.equal(
      findByTestId(document.body, "elevation-waypoint-popover").length,
      0,
    );
    assert.equal(store.getSnapshot(), null);

    await act(async () => {
      root.unmount();
      await Promise.resolve();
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
