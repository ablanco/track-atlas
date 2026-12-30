import assert from "node:assert/strict";
import { test } from "node:test";
import { parseGpx, parseGpxWaypoints } from "../../tracks/gpx";
import type {
  TrackMultiLineString,
  TrackSample,
  TrackWaypoint,
} from "../../tracks/geometry";
import {
  DEFAULT_CLUSTER_THRESHOLD_PX,
  MAX_CHART_WAYPOINT_DISTANCE_METERS,
  clusterChartWaypoints,
  filterChartWaypointsForSection,
  projectChartWaypointsFromTrackData,
  projectTrackWaypointsToChart,
  type ProjectedChartWaypoint,
} from "../../tracks/chart-waypoints";

function makeWaypoint(
  lon: number,
  lat: number,
  overrides: Partial<Omit<TrackWaypoint, "position">> = {},
): TrackWaypoint {
  return {
    position: [lon, lat],
    name: overrides.name ?? "Waypoint",
    description: overrides.description ?? "",
    category: overrides.category ?? "generic",
  };
}

test("exports expected default threshold constants", () => {
  assert.equal(MAX_CHART_WAYPOINT_DISTANCE_METERS, 100);
  assert.equal(DEFAULT_CLUSTER_THRESHOLD_PX, 44);
});

test("projects on-path waypoints onto edges with interpolated distance, elevation, and nearest sampleIndex", () => {
  // Along equator: 0.01 deg lon ≈ 1111.95 m; 0.00045 deg lat ≈ 50.04 m.
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 0],
        [0.01, 0],
        [0.02, 0],
      ],
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 100, speedMps: null },
    { distanceMeters: 1000, elevationMeters: 200, speedMps: 2 },
    { distanceMeters: 2000, elevationMeters: 400, speedMps: 2 },
  ];

  const waypoints: TrackWaypoint[] = [
    makeWaypoint(0.005, 0.00045, {
      name: "Midpoint Spring",
      description: "Cold water",
      category: "drinkingWater",
    }),
    makeWaypoint(0.016, -0.0002, {
      name: "Late Ridge",
      category: "viewpoint",
    }),
    makeWaypoint(0, 0, {
      name: "Trailhead",
      category: "parking",
    }),
    // Slightly past the end of the track (~55 m east of [0.02, 0]) -> clamps t to 1
    makeWaypoint(0.0205, 0, {
      name: "Just Past End",
      category: "shelter",
    }),
  ];

  const projected = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0],
    waypoints,
  });

  assert.equal(projected.length, 4);

  // Ordered by distanceMeters ascending
  assert.equal(projected[0].id, "wpt-2");
  assert.equal(projected[0].sourceIndex, 2);
  assert.equal(projected[0].name, "Trailhead");
  assert.equal(projected[0].category, "parking");
  assert.equal(projected[0].distanceMeters, 0);
  assert.equal(projected[0].lateralDistanceMeters, 0);
  assert.equal(projected[0].sampleIndex, 0);
  assert.equal(projected[0].elevationMeters, 100);

  // Exact midpoint (t = 0.5) picks startSampleIndex (t <= 0.5)
  assert.equal(projected[1].id, "wpt-0");
  assert.equal(projected[1].sourceIndex, 0);
  assert.equal(projected[1].description, "Cold water");
  assert.equal(projected[1].category, "drinkingWater");
  assert.ok(Math.abs(projected[1].distanceMeters - 500) < 1e-6);
  assert.ok(
    projected[1].lateralDistanceMeters > 49 &&
      projected[1].lateralDistanceMeters < 51,
  );
  assert.equal(projected[1].sampleIndex, 0);
  assert.ok(Math.abs((projected[1].elevationMeters ?? 0) - 150) < 1e-6);

  // t = 0.6 on edge 1->2 picks endSampleIndex (2)
  assert.equal(projected[2].id, "wpt-1");
  assert.equal(projected[2].sourceIndex, 1);
  assert.ok(Math.abs(projected[2].distanceMeters - 1600) < 1e-6);
  assert.equal(projected[2].sampleIndex, 2);
  assert.ok(Math.abs((projected[2].elevationMeters ?? 0) - 320) < 1e-6);

  // Clamped at end vertex
  assert.equal(projected[3].id, "wpt-3");
  assert.equal(projected[3].distanceMeters, 2000);
  assert.equal(projected[3].sampleIndex, 2);
  assert.equal(projected[3].elevationMeters, 400);
  assert.ok(
    projected[3].lateralDistanceMeters > 54 &&
      projected[3].lateralDistanceMeters < 57,
  );
});

test("enforces inclusive 100 m proximity filter and respects custom maxLateralDistanceMeters", () => {
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 0],
        [0.01, 0],
      ],
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 10, speedMps: null },
    { distanceMeters: 1112, elevationMeters: 20, speedMps: 1 },
  ];

  // At equator, 100 m ≈ 0.00089932 deg.
  // 0.00089 deg ≈ 98.96 m (inside), 0.00091 deg ≈ 101.19 m (outside).
  const waypoints = [
    makeWaypoint(0.005, 0.00089, { name: "Inside 99m" }),
    makeWaypoint(0.005, 0.00091, { name: "Outside 101m" }),
    makeWaypoint(0.005, 0, { name: "Exact On Path" }),
  ];

  const defaultResult = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0],
    waypoints,
  });
  assert.deepEqual(
    defaultResult.map((w) => w.name),
    ["Inside 99m", "Exact On Path"],
  );

  // Exact inclusive boundary: use the measured lateral distance of Inside 99m
  const exactDistance = defaultResult[0].lateralDistanceMeters;
  const exactBoundaryResult = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0],
    waypoints,
    maxLateralDistanceMeters: exactDistance,
  });
  assert.deepEqual(
    exactBoundaryResult.map((w) => w.name),
    ["Inside 99m", "Exact On Path"],
  );

  // Zero threshold only keeps exact-on-path waypoint
  const zeroResult = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0],
    waypoints,
    maxLateralDistanceMeters: 0,
  });
  assert.deepEqual(
    zeroResult.map((w) => w.name),
    ["Exact On Path"],
  );

  // Invalid thresholds return empty array
  assert.deepEqual(
    projectTrackWaypointsToChart({
      geometry,
      samples,
      segmentStarts: [0],
      waypoints,
      maxLateralDistanceMeters: -1,
    }),
    [],
  );
  assert.deepEqual(
    projectTrackWaypointsToChart({
      geometry,
      samples,
      segmentStarts: [0],
      waypoints,
      maxLateralDistanceMeters: Number.NaN,
    }),
    [],
  );
});

test("loops and out-and-backs emit each waypoint once at its closest pass with deterministic tie-breaking", () => {
  // Out-and-back:
  // Outbound: [0, 0] -> [0.01, 0] (d: 0..1000)
  // Return (shifted slightly north by 0.0002 deg ≈ 22 m): [0.01, 0.0002] -> [0, 0.0002] (d: 1022..2022)
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 0],
        [0.01, 0],
        [0.01, 0.0002],
        [0, 0.0002],
      ],
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 100, speedMps: null },
    { distanceMeters: 1000, elevationMeters: 150, speedMps: 1 },
    { distanceMeters: 1022, elevationMeters: 150, speedMps: 1 },
    { distanceMeters: 2022, elevationMeters: 100, speedMps: 1 },
  ];

  const waypoints = [
    // Closer to return pass (lat 0.00025 is ~5.5 m from return, ~27.8 m from outbound)
    makeWaypoint(0.004, 0.00025, { name: "Closer On Return" }),
    // Exactly equidistant between outbound (lat 0) and return (lat 0.0002) at lat 0.0001
    makeWaypoint(0.004, 0.0001, { name: "Equidistant Tie" }),
  ];

  const projected = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0],
    waypoints,
  });

  assert.equal(projected.length, 2);

  // Equidistant tie prefers earliest pass (lowest distanceMeters = 400 on outbound)
  assert.equal(projected[0].name, "Equidistant Tie");
  assert.ok(Math.abs(projected[0].distanceMeters - 400) < 1e-6);
  assert.equal(projected[0].sampleIndex, 0);

  // Closer on return pass emits at return pass (distance = 1022 + 0.6 * 1000 = 1622)
  assert.equal(projected[1].name, "Closer On Return");
  assert.ok(Math.abs(projected[1].distanceMeters - 1622) < 1e-6);
  assert.equal(projected[1].sampleIndex, 3);
});

test("exact shared-distance ties across GPX segment breaks prefer earliest segmentIndex and sampleIndex", () => {
  // Segment 0 ends at [0.005, 0] (sample 1, distance 500)
  // Segment 1 starts at [0.005, 0] (sample 2, distance 500)
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 0],
        [0.005, 0],
      ],
      [
        [0.005, 0],
        [0.01, 0],
      ],
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 100, speedMps: null },
    { distanceMeters: 500, elevationMeters: 120, speedMps: 1 },
    { distanceMeters: 500, elevationMeters: 180, speedMps: null },
    { distanceMeters: 1000, elevationMeters: 200, speedMps: 1 },
  ];

  const projected = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0, 2],
    waypoints: [makeWaypoint(0.005, 0, { name: "Boundary Point" })],
  });

  assert.equal(projected.length, 1);
  assert.equal(projected[0].distanceMeters, 500);
  assert.equal(projected[0].sampleIndex, 1);
  assert.equal(projected[0].elevationMeters, 120);
});

test("never projects waypoints across GPX track segment breaks", () => {
  // Segment 0: [0, 0] -> [0.002, 0]
  // Gap of ~1.1 km between [0.002, 0] and [0.012, 0]
  // Segment 1: [0.012, 0] -> [0.014, 0]
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 0],
        [0.002, 0],
      ],
      [
        [0.012, 0],
        [0.014, 0],
      ],
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 50, speedMps: null },
    { distanceMeters: 222, elevationMeters: 60, speedMps: 1 },
    { distanceMeters: 222, elevationMeters: 80, speedMps: null },
    { distanceMeters: 444, elevationMeters: 90, speedMps: 1 },
  ];

  const waypoints = [
    // Directly on the phantom bridge between segments (~556 m from either segment)
    makeWaypoint(0.007, 0, { name: "In Segment Break" }),
    // On segment 1 midpoint
    makeWaypoint(0.013, 0.0001, { name: "On Segment 2", category: "summit" }),
  ];

  const projected = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0, 2],
    waypoints,
  });

  assert.equal(projected.length, 1);
  assert.equal(projected[0].id, "wpt-1");
  assert.equal(projected[0].sourceIndex, 1);
  assert.equal(projected[0].name, "On Segment 2");
  assert.ok(Math.abs(projected[0].distanceMeters - 333) < 1e-6);
  assert.equal(projected[0].sampleIndex, 2);
  assert.ok(Math.abs((projected[0].elevationMeters ?? 0) - 85) < 1e-6);
});

test("handles single-point segments, zero-length edges, invalid coordinates, and misaligned inputs safely", () => {
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [[0, 0]], // Single-point segment (sample 0)
      [
        [0.01, 0],
        [0.01, 0], // Zero-length edge (samples 1 -> 2)
      ],
      [], // Empty segment
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 500, speedMps: null },
    { distanceMeters: 100, elevationMeters: 600, speedMps: null },
    { distanceMeters: 100, elevationMeters: 620, speedMps: 0 },
  ];

  const waypoints: TrackWaypoint[] = [
    makeWaypoint(Number.NaN, 0, { name: "NaN Lon" }),
    makeWaypoint(0, 91, { name: "Out of Range Lat" }),
    makeWaypoint(-181, 0, { name: "Out of Range Lon" }),
    makeWaypoint(0, 0.0002, { name: "Near Single Point" }),
    makeWaypoint(0.01, 0.0001, { name: "Near Zero Edge" }),
  ];

  const projected = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0, 1, 3],
    waypoints,
  });

  assert.equal(projected.length, 2);
  assert.equal(projected[0].id, "wpt-3");
  assert.equal(projected[0].sourceIndex, 3);
  assert.equal(projected[0].distanceMeters, 0);
  assert.equal(projected[0].sampleIndex, 0);
  assert.equal(projected[0].elevationMeters, 500);

  assert.equal(projected[1].id, "wpt-4");
  assert.equal(projected[1].sourceIndex, 4);
  assert.equal(projected[1].distanceMeters, 100);
  assert.equal(projected[1].sampleIndex, 1);
  assert.equal(projected[1].elevationMeters, 600);

  // Empty inputs never throw
  assert.deepEqual(
    projectTrackWaypointsToChart({
      geometry: { type: "MultiLineString", coordinates: [] },
      samples: [],
      segmentStarts: [],
      waypoints,
    }),
    [],
  );
});

test("preserves elevation measurement gaps and falls back to nearest finite endpoint when one endpoint is null", () => {
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 0],
        [0.01, 0],
        [0.02, 0],
        [0.03, 0],
      ],
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 100, speedMps: null },
    { distanceMeters: 1000, elevationMeters: null, speedMps: 1 },
    { distanceMeters: 2000, elevationMeters: null, speedMps: 1 },
    { distanceMeters: 3000, elevationMeters: 300, speedMps: 1 },
  ];

  const waypoints = [
    makeWaypoint(0.005, 0, { name: "Start Finite Only" }),
    makeWaypoint(0.015, 0, { name: "Both Missing" }),
    makeWaypoint(0.025, 0, { name: "End Finite Only" }),
  ];

  const projected = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0],
    waypoints,
  });

  assert.equal(projected.length, 3);
  assert.equal(projected[0].elevationMeters, 100);
  assert.equal(projected[1].elevationMeters, null);
  assert.equal(projected[2].elevationMeters, 300);
});

test("projects accurately across the antimeridian (±180°) and near the poles", () => {
  const antimeridianGeometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [179.9995, 10],
        [-179.9995, 10],
      ],
    ],
  };
  const antimeridianSamples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 20, speedMps: null },
    { distanceMeters: 110, elevationMeters: 40, speedMps: 1 },
  ];

  const antimeridianWaypoints = [
    makeWaypoint(180, 10.0002, { name: "At +180" }),
    makeWaypoint(-179.9998, 10.0001, { name: "West of Date Line" }),
    makeWaypoint(0, 10, { name: "Opposite Side Of Earth" }),
  ];

  const antiProjected = projectTrackWaypointsToChart({
    geometry: antimeridianGeometry,
    samples: antimeridianSamples,
    segmentStarts: [0],
    waypoints: antimeridianWaypoints,
  });

  assert.equal(antiProjected.length, 2);
  assert.equal(antiProjected[0].name, "At +180");
  assert.ok(Math.abs(antiProjected[0].distanceMeters - 55) < 0.5);
  assert.ok(
    antiProjected[0].lateralDistanceMeters > 21 &&
      antiProjected[0].lateralDistanceMeters < 24,
  );
  assert.equal(antiProjected[1].name, "West of Date Line");
  assert.ok(Math.abs(antiProjected[1].distanceMeters - 77) < 0.5);
  assert.ok(
    antiProjected[1].lateralDistanceMeters > 10 &&
      antiProjected[1].lateralDistanceMeters < 13,
  );

  // Polar track reaching the North Pole
  const polarGeometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 89.9995],
        [0, 90],
        [90, 90],
      ],
    ],
  };
  const polarSamples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 0, speedMps: null },
    { distanceMeters: 55.6, elevationMeters: 0, speedMps: 1 },
    { distanceMeters: 55.6, elevationMeters: 0, speedMps: 0 },
  ];
  const polarProjected = projectTrackWaypointsToChart({
    geometry: polarGeometry,
    samples: polarSamples,
    segmentStarts: [0],
    waypoints: [makeWaypoint(180, 89.9998, { name: "Near Pole" })],
  });
  assert.equal(polarProjected.length, 1);
  assert.ok(Number.isFinite(polarProjected[0].distanceMeters));
  assert.ok(polarProjected[0].lateralDistanceMeters < 30);
});

test("sorts projected waypoints deterministically by distanceMeters ascending, then sourceIndex ascending", () => {
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 0],
        [0.01, 0],
      ],
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 10, speedMps: null },
    { distanceMeters: 1000, elevationMeters: 20, speedMps: 1 },
  ];

  const waypoints = [
    makeWaypoint(0.008, 0, { name: "Third By Distance" }),
    makeWaypoint(0.005, 0.0001, { name: "Tied First" }),
    makeWaypoint(0.002, 0, { name: "First By Distance" }),
    makeWaypoint(0.005, -0.0001, { name: "Tied Second" }),
  ];

  const projected = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0],
    waypoints,
  });

  assert.deepEqual(
    projected.map((w) => [w.name, w.sourceIndex]),
    [
      ["First By Distance", 2],
      ["Tied First", 1],
      ["Tied Second", 3],
      ["Third By Distance", 0],
    ],
  );
});

test("handles 100,000-point tracks and large waypoint sets quickly using bounding-box culling", () => {
  const pointCount = 100_000;
  const coords: [number, number][] = new Array(pointCount);
  const samples: TrackSample[] = new Array(pointCount);
  // 100,000 points stepping 0.0001 deg (~11.1 m) east along lat 45
  for (let i = 0; i < pointCount; i++) {
    coords[i] = [i * 0.0001, 45];
    samples[i] = {
      distanceMeters: i * 7.86,
      elevationMeters: 500 + (i % 100),
      speedMps: i === 0 ? null : 2,
    };
  }

  const waypoints: TrackWaypoint[] = [];
  // 200 on-path waypoints spread across the 100k track
  for (let i = 0; i < 200; i++) {
    const idx = i * 500;
    waypoints.push(
      makeWaypoint(idx * 0.0001 + 0.00005, 45.0002, {
        name: `OnPath ${i}`,
        category: "viewpoint",
      }),
    );
  }
  // 5,000 off-path waypoints far away
  for (let i = 0; i < 5_000; i++) {
    waypoints.push(
      makeWaypoint((i % 1000) * 0.01, 46 + (i % 10) * 0.1, {
        name: `OffPath ${i}`,
      }),
    );
  }

  const startedAt = performance.now();
  const projected = projectTrackWaypointsToChart({
    geometry: { type: "MultiLineString", coordinates: [coords] },
    samples,
    segmentStarts: [0],
    waypoints,
  });
  const elapsedMs = performance.now() - startedAt;

  assert.equal(projected.length, 200);
  assert.equal(projected[0].name, "OnPath 0");
  assert.equal(projected[199].name, "OnPath 199");
  assert.ok(
    elapsedMs < 1000,
    `expected 100k-point projection to finish well under 1000 ms, took ${elapsedMs.toFixed(1)} ms`,
  );
});

test("filterChartWaypointsForSection filters inclusively to active section bounds", () => {
  const waypoints: ProjectedChartWaypoint[] = [
    {
      id: "wpt-0",
      sourceIndex: 0,
      name: "Before",
      description: "",
      category: "generic",
      distanceMeters: 99.9,
      lateralDistanceMeters: 5,
      sampleIndex: 0,
      elevationMeters: 10,
    },
    {
      id: "wpt-1",
      sourceIndex: 1,
      name: "Start Edge",
      description: "",
      category: "drinkingWater",
      distanceMeters: 100,
      lateralDistanceMeters: 5,
      sampleIndex: 1,
      elevationMeters: 20,
    },
    {
      id: "wpt-2",
      sourceIndex: 2,
      name: "Middle",
      description: "",
      category: "summit",
      distanceMeters: 250,
      lateralDistanceMeters: 5,
      sampleIndex: 2,
      elevationMeters: 30,
    },
    {
      id: "wpt-3",
      sourceIndex: 3,
      name: "End Edge",
      description: "",
      category: "shelter",
      distanceMeters: 500,
      lateralDistanceMeters: 5,
      sampleIndex: 3,
      elevationMeters: 40,
    },
    {
      id: "wpt-4",
      sourceIndex: 4,
      name: "After",
      description: "",
      category: "generic",
      distanceMeters: 500.1,
      lateralDistanceMeters: 5,
      sampleIndex: 4,
      elevationMeters: 50,
    },
  ];

  assert.deepEqual(
    filterChartWaypointsForSection(waypoints, 100, 500).map((w) => w.id),
    ["wpt-1", "wpt-2", "wpt-3"],
  );
  assert.deepEqual(filterChartWaypointsForSection(waypoints, 600, 700), []);
  assert.deepEqual(
    filterChartWaypointsForSection(waypoints, Number.NaN, 500),
    [],
  );
});

function makeProjected(
  sourceIndex: number,
  distanceMeters: number,
  category: TrackWaypoint["category"] = "generic",
  sampleIndex = sourceIndex,
): ProjectedChartWaypoint {
  return {
    id: `wpt-${sourceIndex}`,
    sourceIndex,
    name: `W${sourceIndex}`,
    description: "",
    category,
    distanceMeters,
    lateralDistanceMeters: 0,
    sampleIndex,
    elevationMeters: 100,
  };
}

test("clusterChartWaypoints keeps separated waypoints as singletons and merges overlapping ones", () => {
  // plotWidthPx = 1000 over distance [0, 1000] -> 1 px per meter
  const waypoints = [
    makeProjected(0, 100, "drinkingWater", 10),
    makeProjected(1, 120, "drinkingWater", 12), // 20 px from 100 -> merges (uniform drinkingWater)
    makeProjected(2, 500, "summit", 50), // 390 px from 110 -> singleton
    makeProjected(3, 800, "food", 80),
    makeProjected(4, 830, "shelter", 83), // 30 px from 800 -> merges (mixed -> generic)
  ];

  const clusters = clusterChartWaypoints(waypoints, {
    minDistanceMeters: 0,
    maxDistanceMeters: 1000,
    plotWidthPx: 1000,
  });

  assert.equal(clusters.length, 3);

  assert.equal(clusters[0].id, "cluster-0-2");
  assert.equal(clusters[0].distanceMeters, 110);
  assert.equal(clusters[0].pixelX, 110);
  assert.equal(clusters[0].category, "drinkingWater");
  assert.equal(clusters[0].sampleIndex, 10);
  assert.deepEqual(
    clusters[0].waypoints.map((w) => w.sourceIndex),
    [0, 1],
  );

  assert.equal(clusters[1].id, "wpt-2");
  assert.equal(clusters[1].distanceMeters, 500);
  assert.equal(clusters[1].pixelX, 500);
  assert.equal(clusters[1].category, "summit");
  assert.equal(clusters[1].sampleIndex, 50);

  assert.equal(clusters[2].id, "cluster-3-2");
  assert.equal(clusters[2].distanceMeters, 815);
  assert.equal(clusters[2].pixelX, 815);
  assert.equal(clusters[2].category, "generic");
  assert.equal(clusters[2].sampleIndex, 80);
  assert.deepEqual(
    clusters[2].waypoints.map((w) => w.sourceIndex),
    [3, 4],
  );
});

test("clusterChartWaypoints guarantees minimum pixel spacing after recomputing cluster centers", () => {
  // 1 px per meter, threshold 44 px:
  // 0 and 40 merge -> center 20; 62 is 42 px from 20 (< 44) -> must also merge!
  // Also test chained clusters where recomputed centers collide.
  const waypoints = [
    makeProjected(0, 0, "viewpoint"),
    makeProjected(1, 40, "viewpoint"),
    makeProjected(2, 62, "viewpoint"),
    makeProjected(3, 120, "food"),
    makeProjected(4, 160, "food"),
    makeProjected(5, 182, "food"),
  ];

  const clusters = clusterChartWaypoints(waypoints, {
    minDistanceMeters: 0,
    maxDistanceMeters: 300,
    plotWidthPx: 300,
    thresholdPx: 44,
  });

  for (let i = 0; i < clusters.length - 1; i++) {
    assert.ok(
      clusters[i + 1].pixelX - clusters[i].pixelX >= 44,
      `clusters ${i} (${clusters[i].pixelX}) and ${i + 1} (${clusters[i + 1].pixelX}) overlap`,
    );
  }
  assert.equal(clusters.length, 2);
  assert.equal(clusters[0].waypoints.length, 3);
  assert.ok(Math.abs(clusters[0].distanceMeters - (0 + 40 + 62) / 3) < 1e-9);
  assert.equal(clusters[1].waypoints.length, 3);
  assert.ok(
    Math.abs(clusters[1].distanceMeters - (120 + 160 + 182) / 3) < 1e-9,
  );
});

test("clusterChartWaypoints handles edge cases: empty, invalid width, zero-span section, unsorted input, and threshold 0", () => {
  const waypoints = [
    makeProjected(2, 50, "summit"),
    makeProjected(0, 50, "summit"),
  ];

  assert.deepEqual(
    clusterChartWaypoints([], {
      minDistanceMeters: 0,
      maxDistanceMeters: 100,
      plotWidthPx: 400,
    }),
    [],
  );
  assert.deepEqual(
    clusterChartWaypoints(waypoints, {
      minDistanceMeters: 0,
      maxDistanceMeters: 100,
      plotWidthPx: 0,
    }),
    [],
  );
  assert.deepEqual(
    clusterChartWaypoints(waypoints, {
      minDistanceMeters: 0,
      maxDistanceMeters: 100,
      plotWidthPx: -10,
    }),
    [],
  );
  assert.deepEqual(
    clusterChartWaypoints(waypoints, {
      minDistanceMeters: Number.NaN,
      maxDistanceMeters: 100,
      plotWidthPx: 400,
    }),
    [],
  );

  // Zero-span section maps to plotWidthPx / 2 and sorts members by sourceIndex
  const zeroSpan = clusterChartWaypoints(waypoints, {
    minDistanceMeters: 50,
    maxDistanceMeters: 50,
    plotWidthPx: 400,
  });
  assert.equal(zeroSpan.length, 1);
  assert.equal(zeroSpan[0].pixelX, 200);
  assert.equal(zeroSpan[0].distanceMeters, 50);
  assert.deepEqual(
    zeroSpan[0].waypoints.map((w) => w.sourceIndex),
    [0, 2],
  );

  // thresholdPx = 0 keeps distinct waypoints unmerged
  const unmerged = clusterChartWaypoints(
    [makeProjected(0, 10), makeProjected(1, 11)],
    {
      minDistanceMeters: 0,
      maxDistanceMeters: 100,
      plotWidthPx: 100,
      thresholdPx: 0,
    },
  );
  assert.equal(unmerged.length, 2);
});

test("clusterChartWaypoints maintains strict >= thresholdPx separation under IEEE-754 mean rounding and dense inputs", () => {
  // (44.1 + 44.1 + 44.1) / 3 = 44.099999999999994 -> 44.099999999999994 - 0.1 < 44
  const ieeeEdge = clusterChartWaypoints(
    [
      makeProjected(0, 0.1, "food"),
      makeProjected(1, 44.1, "food"),
      makeProjected(2, 44.1, "food"),
      makeProjected(3, 44.1, "food"),
    ],
    {
      minDistanceMeters: 0,
      maxDistanceMeters: 100,
      plotWidthPx: 100,
      thresholdPx: 44,
    },
  );
  for (let i = 0; i < ieeeEdge.length - 1; i++) {
    assert.ok(ieeeEdge[i + 1].pixelX - ieeeEdge[i].pixelX >= 44);
  }

  // Dense distribution across 200 waypoints on a narrow 320px mobile chart
  const dense = Array.from({ length: 200 }, (_, i) =>
    makeProjected(i, i * 17.3, i % 3 === 0 ? "viewpoint" : "drinkingWater", i),
  );
  const clusters = clusterChartWaypoints(dense, {
    minDistanceMeters: 0,
    maxDistanceMeters: 200 * 17.3,
    plotWidthPx: 320,
    thresholdPx: DEFAULT_CLUSTER_THRESHOLD_PX,
  });
  assert.ok(clusters.length >= 1 && clusters.length <= Math.ceil(320 / 44) + 1);
  let totalMembers = 0;
  for (let i = 0; i < clusters.length; i++) {
    totalMembers += clusters[i].waypoints.length;
    assert.ok(clusters[i].pixelX >= 0 && clusters[i].pixelX <= 320);
    if (i > 0) {
      assert.ok(
        clusters[i].pixelX - clusters[i - 1].pixelX >=
          DEFAULT_CLUSTER_THRESHOLD_PX,
      );
    }
  }
  assert.equal(totalMembers, dense.length);
});

test("skips misaligned segmentStarts, truncated samples, and invalid interior vertices without throwing", () => {
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 0],
        [0.001, 0],
      ],
      [
        [0.002, 0],
        [Number.NaN, 0],
        [0.004, 0],
        [0.005, 0],
      ],
      [
        [0.01, 0],
        [0.011, 0],
      ],
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 10, speedMps: null },
    { distanceMeters: 100, elevationMeters: 20, speedMps: 1 },
    { distanceMeters: 200, elevationMeters: 30, speedMps: 1 },
    { distanceMeters: 300, elevationMeters: 40, speedMps: 1 },
  ];

  // Segment 0 has invalid negative start; segment 1 has NaN at index 1 and valid edge [2]->[3];
  // segment 2 has out-of-range start 99.
  const projected = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [-1, 0, 99],
    waypoints: [
      makeWaypoint(0.0045, 0, { name: "Valid Edge After NaN" }),
      makeWaypoint(0.0105, 0, { name: "Out Of Range Segment" }),
    ],
  });

  assert.equal(projected.length, 1);
  assert.equal(projected[0].name, "Valid Edge After NaN");
  assert.ok(Math.abs(projected[0].distanceMeters - 250) < 1e-6);
  assert.equal(projected[0].sampleIndex, 2);
});

test("selects startSampleIndex when t <= 0.5 and endSampleIndex when t > 0.5", () => {
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 0],
        [0.01, 0],
      ],
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 100, speedMps: null },
    { distanceMeters: 1000, elevationMeters: 200, speedMps: 1 },
  ];

  const projected = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0],
    waypoints: [
      makeWaypoint(0.0049, 0, { name: "Before Mid" }),
      makeWaypoint(0.005, 0, { name: "Exact Mid" }),
      makeWaypoint(0.0051, 0, { name: "After Mid" }),
    ],
  });

  assert.deepEqual(
    projected.map((w) => [w.name, w.sampleIndex]),
    [
      ["Before Mid", 0],
      ["Exact Mid", 0],
      ["After Mid", 1],
    ],
  );
});

test("integrates with parseGpx and parseGpxWaypoints on a realistic multi-segment GPX document", () => {
  const gpx = Buffer.from(
    '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1">' +
      '<wpt lat="40.0002" lon="-3.005"><name>Mountain Spring</name><desc>Fresh water</desc><type>Drinking Water</type></wpt>' +
      '<wpt lat="40.01" lon="-3.005"><name>Far Village</name><sym>Restaurant</sym></wpt>' +
      '<wpt lat="40.0001" lon="-2.985"><name>Trail Refuge</name><sym>Shelter</sym></wpt>' +
      "<trk>" +
      "<trkseg>" +
      '<trkpt lat="40.0" lon="-3.01"><ele>1000</ele></trkpt>' +
      '<trkpt lat="40.0" lon="-3.00"><ele>1200</ele></trkpt>' +
      "</trkseg>" +
      "<trkseg>" +
      '<trkpt lat="40.0" lon="-2.99"><ele>1300</ele></trkpt>' +
      '<trkpt lat="40.0" lon="-2.98"><ele>1500</ele></trkpt>' +
      "</trkseg>" +
      "</trk>" +
      "</gpx>",
  );

  const track = parseGpx(gpx);
  const waypoints = parseGpxWaypoints(gpx);
  const projected = projectTrackWaypointsToChart({
    geometry: track.geometry,
    samples: track.samples,
    segmentStarts: track.segmentStarts,
    waypoints,
  });

  assert.equal(projected.length, 2);
  assert.equal(projected[0].id, "wpt-0");
  assert.equal(projected[0].name, "Mountain Spring");
  assert.equal(projected[0].description, "Fresh water");
  assert.equal(projected[0].category, "drinkingWater");
  assert.ok(projected[0].lateralDistanceMeters < 25);
  assert.ok(
    Math.abs(
      projected[0].distanceMeters - track.samples[1].distanceMeters / 2,
    ) < 1,
  );
  assert.ok(Math.abs((projected[0].elevationMeters ?? 0) - 1100) < 1);

  assert.equal(projected[1].id, "wpt-2");
  assert.equal(projected[1].name, "Trail Refuge");
  assert.equal(projected[1].category, "shelter");
  assert.ok(projected[1].lateralDistanceMeters < 15);
  const seg2MidDistance =
    (track.samples[2].distanceMeters + track.samples[3].distanceMeters) / 2;
  assert.ok(Math.abs(projected[1].distanceMeters - seg2MidDistance) < 1);
  assert.ok(Math.abs((projected[1].elevationMeters ?? 0) - 1400) < 1);
});

test("normalizes high-latitude wide-longitude edges relative to edge midpoint instead of start vertex", () => {
  // At lat = 89.99°, 180° of longitude spans ~2224 m along the parallel;
  // an edge from lon 0° to lon 179° with a waypoint at lon -179.9° lies
  // only ~1.1° (~21 m) past the end vertex (lon 179°), NOT near lon 0°.
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 89.99],
        [179, 89.99],
      ],
    ],
  };
  const samples: TrackSample[] = [
    { distanceMeters: 0, elevationMeters: 10, speedMps: null },
    { distanceMeters: 2224, elevationMeters: 30, speedMps: 1 },
  ];

  const projected = projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts: [0],
    waypoints: [
      makeWaypoint(-179.9, 89.99, { name: "Just Past 179E" }),
      makeWaypoint(170, 89.99, { name: "Near End Interior" }),
    ],
  });

  assert.equal(projected.length, 2);
  // Interior waypoint at lon 170° projects near t = 170 / 179 ≈ 0.9497
  assert.equal(projected[0].name, "Near End Interior");
  assert.equal(projected[0].sampleIndex, 1);
  assert.ok(
    Math.abs(projected[0].distanceMeters - (170 / 179) * 2224) < 5,
    `expected distance near ${((170 / 179) * 2224).toFixed(1)}, got ${projected[0].distanceMeters}`,
  );

  // Waypoint at lon -179.9° clamps to t = 1 (end vertex at 179°), NOT t = 0
  assert.equal(projected[1].name, "Just Past 179E");
  assert.equal(projected[1].distanceMeters, 2224);
  assert.equal(projected[1].sampleIndex, 1);
  assert.equal(projected[1].elevationMeters, 30);
  assert.ok(
    projected[1].lateralDistanceMeters < 25,
    `expected lateral distance < 25 m from 179°E, got ${projected[1].lateralDistanceMeters}`,
  );
});

test("projectChartWaypointsFromTrackData validates raw track data payloads and short-circuits empty waypoints", () => {
  const geometry: TrackMultiLineString = {
    type: "MultiLineString",
    coordinates: [
      [
        [0, 0],
        [0.01, 0],
      ],
    ],
  };
  const waypoints = [
    makeWaypoint(0.005, 0.0001, {
      name: "Midpoint",
      category: "drinkingWater",
    }),
  ];

  // Valid payload projects qualifying waypoints (including null and omitted elevationMeters)
  const valid = projectChartWaypointsFromTrackData(geometry, waypoints, {
    samples: [
      { distanceMeters: 0, elevationMeters: 100 },
      { distanceMeters: 1000, elevationMeters: null },
    ],
    segmentStarts: [0],
  });
  assert.equal(valid.length, 1);
  assert.equal(valid[0].name, "Midpoint");
  assert.ok(Math.abs(valid[0].distanceMeters - 500) < 1e-6);
  assert.equal(valid[0].elevationMeters, 100);

  const undefinedElevation = projectChartWaypointsFromTrackData(
    geometry,
    waypoints,
    {
      samples: [{ distanceMeters: 0 }, { distanceMeters: 1000 }],
      segmentStarts: [0],
    },
  );
  assert.equal(undefinedElevation.length, 1);
  assert.equal(undefinedElevation[0].elevationMeters, null);

  // Empty waypoints short-circuit even when data is malformed
  assert.deepEqual(projectChartWaypointsFromTrackData(geometry, [], null), []);
  assert.deepEqual(
    projectChartWaypointsFromTrackData(geometry, [], "invalid"),
    [],
  );

  // Malformed or missing payload fields return [] safely
  const invalidPayloads: unknown[] = [
    null,
    undefined,
    "not-an-object",
    {},
    { samples: [], segmentStarts: [0] },
    {
      samples: [{ distanceMeters: 0, elevationMeters: 10 }],
      segmentStarts: [],
    },
    {
      samples: [{ distanceMeters: 0, elevationMeters: 10 }],
      segmentStarts: "bad",
    },
    {
      samples: [{ distanceMeters: 0, elevationMeters: 10 }],
      segmentStarts: [-1],
    },
    {
      samples: [{ distanceMeters: 0, elevationMeters: 10 }],
      segmentStarts: [1],
    },
    {
      samples: [{ distanceMeters: 0, elevationMeters: 10 }],
      segmentStarts: [0.5],
    },
    {
      samples: [null, { distanceMeters: 1000, elevationMeters: 20 }],
      segmentStarts: [0],
    },
    {
      samples: [
        { distanceMeters: Number.NaN, elevationMeters: 10 },
        { distanceMeters: 1000, elevationMeters: 20 },
      ],
      segmentStarts: [0],
    },
    {
      samples: [
        { distanceMeters: 0, elevationMeters: Number.POSITIVE_INFINITY },
        { distanceMeters: 1000, elevationMeters: 20 },
      ],
      segmentStarts: [0],
    },
    {
      samples: [
        { distanceMeters: 0, elevationMeters: "100" },
        { distanceMeters: 1000, elevationMeters: 20 },
      ],
      segmentStarts: [0],
    },
  ];
  for (const payload of invalidPayloads) {
    assert.deepEqual(
      projectChartWaypointsFromTrackData(geometry, waypoints, payload),
      [],
    );
  }
});
