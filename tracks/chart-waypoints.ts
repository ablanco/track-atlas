import type {
  TrackMultiLineString,
  TrackPosition,
  TrackSample,
  TrackWaypoint,
  WaypointCategory,
} from "./geometry";

export const MAX_CHART_WAYPOINT_DISTANCE_METERS = 100;
export const DEFAULT_CLUSTER_THRESHOLD_PX = 44;

const EARTH_RADIUS_METERS = 6_371_008.8;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const METERS_PER_DEGREE_LAT = EARTH_RADIUS_METERS * DEG_TO_RAD;
const CHUNK_EDGE_COUNT = 64;
const BLOCK_CHUNK_COUNT = 16;
const DISTANCE_TIE_EPSILON_METERS = 1e-9;
const POLE_COS_EPSILON = 1e-12;

export type ProjectedChartWaypoint = {
  id: string;
  sourceIndex: number;
  name: string;
  description: string;
  category: WaypointCategory;
  distanceMeters: number;
  lateralDistanceMeters: number;
  sampleIndex: number;
  elevationMeters: number | null;
};

export type ChartWaypointCluster = {
  id: string;
  distanceMeters: number;
  pixelX: number;
  category: WaypointCategory;
  sampleIndex: number;
  waypoints: ProjectedChartWaypoint[];
};

export type ProjectTrackWaypointsInput = {
  geometry: TrackMultiLineString;
  samples: readonly TrackSample[];
  segmentStarts: readonly number[];
  waypoints: readonly TrackWaypoint[];
  maxLateralDistanceMeters?: number;
};

export type ClusterChartWaypointsOptions = {
  minDistanceMeters: number;
  maxDistanceMeters: number;
  plotWidthPx: number;
  thresholdPx?: number;
};

type BoundingBox = {
  minLat: number;
  maxLat: number;
  centerLon: number;
  halfSpanLon: number;
  lonMarginDeg: number;
  checkLon: boolean;
};

type EdgeChunk = {
  edgeStart: number;
  edgeEnd: number; // exclusive; for single-point segments, edgeStart === 0 && edgeEnd === 0
  box: BoundingBox;
};

type ChunkBlock = {
  chunks: EdgeChunk[];
  box: BoundingBox;
};

type IndexedSegment = {
  segmentIndex: number;
  segStart: number;
  part: readonly TrackPosition[];
  singlePoint: boolean;
  box: BoundingBox;
  blocks: ChunkBlock[];
};

type CandidateMatch = {
  lateralDistanceMeters: number;
  distanceMeters: number;
  segmentIndex: number;
  sampleIndex: number;
  elevationMeters: number | null;
};

function isValidPosition(position: unknown): position is TrackPosition {
  return (
    Array.isArray(position) &&
    position.length >= 2 &&
    Number.isFinite(position[0]) &&
    Number.isFinite(position[1]) &&
    Math.abs(position[0]) <= 180 &&
    Math.abs(position[1]) <= 90
  );
}

/** Normalize any longitude difference or angle in degrees into [-180, 180). */
function normalizeDeltaLon(deltaLon: number): number {
  return ((((deltaLon + 180) % 360) + 360) % 360) - 180;
}

/** Wrap a longitude in degrees into [-180, 180). */
function wrapLongitude(lon: number): number {
  return normalizeDeltaLon(lon);
}

/** Great-circle surface distance on the WGS84 mean-radius sphere. */
function haversineDistanceMeters(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number,
): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = normalizeDeltaLon(lon2 - lon1) * DEG_TO_RAD;
  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLon = Math.sin(dLon / 2);
  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      sinHalfLon *
      sinHalfLon;
  const clamped = a <= 0 ? 0 : a >= 1 ? 1 : a;
  return (
    2 *
    EARTH_RADIUS_METERS *
    Math.atan2(Math.sqrt(clamped), Math.sqrt(1 - clamped))
  );
}

function createBoundingBox(
  minLat: number,
  maxLat: number,
  unwrappedMinLon: number,
  unwrappedMaxLon: number,
  latMarginDeg: number,
  angularRadius: number,
): BoundingBox {
  const lonSpan = unwrappedMaxLon - unwrappedMinLon;
  const worstLatDeg =
    Math.max(Math.abs(minLat), Math.abs(maxLat)) + latMarginDeg;
  let checkLon = false;
  let centerLon = 0;
  let halfSpanLon = 180;
  let lonMarginDeg = 180;

  if (lonSpan < 170 && worstLatDeg < 89 && angularRadius < Math.PI / 2) {
    const cosWorstLat = Math.cos(worstLatDeg * DEG_TO_RAD);
    const ratio = Math.sin(angularRadius / 2) / cosWorstLat;
    if (ratio < 0.99) {
      lonMarginDeg = 2 * Math.asin(ratio) * RAD_TO_DEG + 1e-6;
      halfSpanLon = lonSpan * 0.5;
      if (halfSpanLon + lonMarginDeg < 180) {
        centerLon = wrapLongitude((unwrappedMinLon + unwrappedMaxLon) * 0.5);
        checkLon = true;
      }
    }
  }

  return {
    minLat: minLat - latMarginDeg,
    maxLat: maxLat + latMarginDeg,
    centerLon,
    halfSpanLon,
    lonMarginDeg,
    checkLon,
  };
}

function isInsideBoundingBox(
  lon: number,
  lat: number,
  box: BoundingBox,
): boolean {
  if (lat < box.minLat || lat > box.maxLat) return false;
  if (
    box.checkLon &&
    Math.abs(normalizeDeltaLon(lon - box.centerLon)) >
      box.halfSpanLon + box.lonMarginDeg
  ) {
    return false;
  }
  return true;
}

type SpanAccumulator = {
  hasData: boolean;
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
  curLon: number;
  prevLon: number;
};

function createSpanAccumulator(): SpanAccumulator {
  return {
    hasData: false,
    minLat: Infinity,
    maxLat: -Infinity,
    minLon: Infinity,
    maxLon: -Infinity,
    curLon: 0,
    prevLon: 0,
  };
}

function addEdgeToSpan(
  acc: SpanAccumulator,
  lon0: number,
  lat0: number,
  lon1: number,
  lat1: number,
): void {
  if (!acc.hasData) {
    acc.hasData = true;
    acc.curLon = lon0;
    acc.minLon = lon0;
    acc.maxLon = lon0;
    acc.minLat = lat0;
    acc.maxLat = lat0;
  } else {
    acc.curLon += normalizeDeltaLon(lon0 - acc.prevLon);
    if (acc.curLon < acc.minLon) acc.minLon = acc.curLon;
    if (acc.curLon > acc.maxLon) acc.maxLon = acc.curLon;
    if (lat0 < acc.minLat) acc.minLat = lat0;
    if (lat0 > acc.maxLat) acc.maxLat = lat0;
  }
  const nextLon = acc.curLon + normalizeDeltaLon(lon1 - lon0);
  if (nextLon < acc.minLon) acc.minLon = nextLon;
  if (nextLon > acc.maxLon) acc.maxLon = nextLon;
  if (lat1 < acc.minLat) acc.minLat = lat1;
  if (lat1 > acc.maxLat) acc.maxLat = lat1;
  acc.curLon = nextLon;
  acc.prevLon = lon1;
}

function buildIndexedSegments(
  geometry: TrackMultiLineString,
  samples: readonly TrackSample[],
  segmentStarts: readonly number[],
  latMarginDeg: number,
  angularRadius: number,
): IndexedSegment[] {
  const segments: IndexedSegment[] = [];
  const segmentCount = Math.min(
    geometry.coordinates.length,
    segmentStarts.length,
  );

  for (let s = 0; s < segmentCount; s++) {
    const part = geometry.coordinates[s];
    const segStart = segmentStarts[s];
    if (
      !Array.isArray(part) ||
      part.length === 0 ||
      !Number.isInteger(segStart) ||
      segStart < 0 ||
      segStart >= samples.length
    ) {
      continue;
    }

    const usableLength = Math.min(part.length, samples.length - segStart);
    if (usableLength === 1) {
      const point = part[0];
      const sample = samples[segStart];
      if (!isValidPosition(point) || !Number.isFinite(sample.distanceMeters)) {
        continue;
      }
      const box = createBoundingBox(
        point[1],
        point[1],
        point[0],
        point[0],
        latMarginDeg,
        angularRadius,
      );
      segments.push({
        segmentIndex: s,
        segStart,
        part,
        singlePoint: true,
        box,
        blocks: [
          {
            chunks: [{ edgeStart: 0, edgeEnd: 0, box }],
            box,
          },
        ],
      });
      continue;
    }

    const edgeCount = usableLength - 1;
    const segSpan = createSpanAccumulator();
    const blocks: ChunkBlock[] = [];

    for (
      let blockEdgeStart = 0;
      blockEdgeStart < edgeCount;
      blockEdgeStart += CHUNK_EDGE_COUNT * BLOCK_CHUNK_COUNT
    ) {
      const blockEdgeEnd = Math.min(
        edgeCount,
        blockEdgeStart + CHUNK_EDGE_COUNT * BLOCK_CHUNK_COUNT,
      );
      const blockSpan = createSpanAccumulator();
      const chunks: EdgeChunk[] = [];

      for (
        let chunkEdgeStart = blockEdgeStart;
        chunkEdgeStart < blockEdgeEnd;
        chunkEdgeStart += CHUNK_EDGE_COUNT
      ) {
        const chunkEdgeEnd = Math.min(
          blockEdgeEnd,
          chunkEdgeStart + CHUNK_EDGE_COUNT,
        );
        const chunkSpan = createSpanAccumulator();

        for (let e = chunkEdgeStart; e < chunkEdgeEnd; e++) {
          const p0 = part[e];
          const p1 = part[e + 1];
          const s0 = samples[segStart + e];
          const s1 = samples[segStart + e + 1];
          if (
            !isValidPosition(p0) ||
            !isValidPosition(p1) ||
            !Number.isFinite(s0.distanceMeters) ||
            !Number.isFinite(s1.distanceMeters)
          ) {
            continue;
          }
          addEdgeToSpan(chunkSpan, p0[0], p0[1], p1[0], p1[1]);
          addEdgeToSpan(blockSpan, p0[0], p0[1], p1[0], p1[1]);
          addEdgeToSpan(segSpan, p0[0], p0[1], p1[0], p1[1]);
        }

        if (chunkSpan.hasData) {
          chunks.push({
            edgeStart: chunkEdgeStart,
            edgeEnd: chunkEdgeEnd,
            box: createBoundingBox(
              chunkSpan.minLat,
              chunkSpan.maxLat,
              chunkSpan.minLon,
              chunkSpan.maxLon,
              latMarginDeg,
              angularRadius,
            ),
          });
        }
      }

      if (chunks.length > 0 && blockSpan.hasData) {
        blocks.push({
          chunks,
          box: createBoundingBox(
            blockSpan.minLat,
            blockSpan.maxLat,
            blockSpan.minLon,
            blockSpan.maxLon,
            latMarginDeg,
            angularRadius,
          ),
        });
      }
    }

    if (blocks.length > 0 && segSpan.hasData) {
      segments.push({
        segmentIndex: s,
        segStart,
        part,
        singlePoint: false,
        box: createBoundingBox(
          segSpan.minLat,
          segSpan.maxLat,
          segSpan.minLon,
          segSpan.maxLon,
          latMarginDeg,
          angularRadius,
        ),
        blocks,
      });
    }
  }

  return segments;
}

function interpolateElevation(
  e0: number | null,
  e1: number | null,
  t: number,
): number | null {
  const has0 = typeof e0 === "number" && Number.isFinite(e0);
  const has1 = typeof e1 === "number" && Number.isFinite(e1);
  if (has0 && has1) {
    if (t === 0) return e0;
    if (t === 1) return e1;
    return e0 + t * (e1 - e0);
  }
  if (has0) return e0;
  if (has1) return e1;
  return null;
}

function isBetterMatch(
  candidate: CandidateMatch,
  current: CandidateMatch | null,
): boolean {
  if (!current) return true;
  const diff = candidate.lateralDistanceMeters - current.lateralDistanceMeters;
  if (Math.abs(diff) > DISTANCE_TIE_EPSILON_METERS) {
    return diff < 0;
  }
  if (candidate.distanceMeters !== current.distanceMeters) {
    return candidate.distanceMeters < current.distanceMeters;
  }
  if (candidate.segmentIndex !== current.segmentIndex) {
    return candidate.segmentIndex < current.segmentIndex;
  }
  return candidate.sampleIndex < current.sampleIndex;
}

/**
 * Project GPX waypoints onto a track's recorded edges within a lateral distance
 * threshold, without bridging GPX track segment breaks.
 */
export function projectTrackWaypointsToChart(
  input: ProjectTrackWaypointsInput,
): ProjectedChartWaypoint[] {
  const {
    geometry,
    samples,
    segmentStarts,
    waypoints,
    maxLateralDistanceMeters = MAX_CHART_WAYPOINT_DISTANCE_METERS,
  } = input;

  if (
    !Number.isFinite(maxLateralDistanceMeters) ||
    maxLateralDistanceMeters < 0 ||
    !Array.isArray(waypoints) ||
    waypoints.length === 0 ||
    !Array.isArray(samples) ||
    samples.length === 0 ||
    !Array.isArray(geometry?.coordinates) ||
    geometry.coordinates.length === 0 ||
    !Array.isArray(segmentStarts) ||
    segmentStarts.length === 0
  ) {
    return [];
  }

  const latMarginDeg =
    (maxLateralDistanceMeters / METERS_PER_DEGREE_LAT) * 1.05 + 1e-6;
  const angularRadius = (maxLateralDistanceMeters * 1.05) / EARTH_RADIUS_METERS;
  const indexedSegments = buildIndexedSegments(
    geometry,
    samples,
    segmentStarts,
    latMarginDeg,
    angularRadius,
  );
  if (indexedSegments.length === 0) return [];

  const projected: ProjectedChartWaypoint[] = [];

  for (let sourceIndex = 0; sourceIndex < waypoints.length; sourceIndex++) {
    const waypoint = waypoints[sourceIndex];
    if (!waypoint || !isValidPosition(waypoint.position)) continue;
    const [wLon, wLat] = waypoint.position;

    let best: CandidateMatch | null = null;

    for (let sIdx = 0; sIdx < indexedSegments.length; sIdx++) {
      const segment = indexedSegments[sIdx];
      if (!isInsideBoundingBox(wLon, wLat, segment.box)) continue;

      if (segment.singlePoint) {
        const [pLon, pLat] = segment.part[0];
        const lateralDistanceMeters = haversineDistanceMeters(
          wLon,
          wLat,
          pLon,
          pLat,
        );
        if (lateralDistanceMeters <= maxLateralDistanceMeters) {
          const sample = samples[segment.segStart];
          const elevationMeters =
            typeof sample.elevationMeters === "number" &&
            Number.isFinite(sample.elevationMeters)
              ? sample.elevationMeters
              : null;
          const candidate: CandidateMatch = {
            lateralDistanceMeters,
            distanceMeters: sample.distanceMeters,
            segmentIndex: segment.segmentIndex,
            sampleIndex: segment.segStart,
            elevationMeters,
          };
          if (isBetterMatch(candidate, best)) {
            best = candidate;
          }
        }
        continue;
      }

      const { part, segStart, segmentIndex, blocks } = segment;
      for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
        const block = blocks[bIdx];
        if (!isInsideBoundingBox(wLon, wLat, block.box)) continue;

        const { chunks } = block;
        for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
          const chunk = chunks[cIdx];
          if (!isInsideBoundingBox(wLon, wLat, chunk.box)) continue;

          for (let e = chunk.edgeStart; e < chunk.edgeEnd; e++) {
            const p0 = part[e];
            const p1 = part[e + 1];
            const startSampleIndex = segStart + e;
            const endSampleIndex = startSampleIndex + 1;
            const s0 = samples[startSampleIndex];
            const s1 = samples[endSampleIndex];

            if (
              !isValidPosition(p0) ||
              !isValidPosition(p1) ||
              !Number.isFinite(s0.distanceMeters) ||
              !Number.isFinite(s1.distanceMeters)
            ) {
              continue;
            }

            const [lon0, lat0] = p0;
            const [lon1, lat1] = p1;

            const refLat = (lat0 + lat1) * 0.5;
            const rawCosLat = Math.cos(refLat * DEG_TO_RAD);
            const cosLat = rawCosLat < POLE_COS_EPSILON ? 0 : rawCosLat;

            const abLon = normalizeDeltaLon(lon1 - lon0);
            const abLat = lat1 - lat0;
            let awLon = normalizeDeltaLon(wLon - lon0);
            const midDeltaLon = awLon - abLon * 0.5;
            if (midDeltaLon > 180) {
              awLon -= 360;
            } else if (midDeltaLon < -180) {
              awLon += 360;
            }
            const awLat = wLat - lat0;

            const abX = abLon * cosLat;
            const awX = awLon * cosLat;
            const abLenSq = abX * abX + abLat * abLat;

            let t = 0;
            if (abLenSq > 0) {
              const rawT = (awX * abX + awLat * abLat) / abLenSq;
              t = rawT <= 0 ? 0 : rawT >= 1 ? 1 : rawT;
            }

            const projLon =
              t === 0 ? lon0 : t === 1 ? lon1 : wrapLongitude(lon0 + t * abLon);
            const projLat = t === 0 ? lat0 : t === 1 ? lat1 : lat0 + t * abLat;

            // Exact spherical lower bound: surface distance >= R * |dLat|.
            if (Math.abs(wLat - projLat) > latMarginDeg) continue;

            const lateralDistanceMeters = haversineDistanceMeters(
              wLon,
              wLat,
              projLon,
              projLat,
            );
            if (lateralDistanceMeters > maxLateralDistanceMeters) continue;

            const d0 = s0.distanceMeters;
            const d1 = s1.distanceMeters;
            const rawDistance =
              t === 0 ? d0 : t === 1 ? d1 : d0 + t * (d1 - d0);
            const minD = Math.min(d0, d1);
            const maxD = Math.max(d0, d1);
            const distanceMeters =
              rawDistance < minD
                ? minD
                : rawDistance > maxD
                  ? maxD
                  : rawDistance;
            if (!Number.isFinite(distanceMeters)) continue;

            const candidate: CandidateMatch = {
              lateralDistanceMeters,
              distanceMeters,
              segmentIndex,
              sampleIndex: t <= 0.5 ? startSampleIndex : endSampleIndex,
              elevationMeters: interpolateElevation(
                s0.elevationMeters,
                s1.elevationMeters,
                t,
              ),
            };
            if (isBetterMatch(candidate, best)) {
              best = candidate;
            }
          }
        }
      }
    }

    if (best) {
      projected.push({
        id: `wpt-${sourceIndex}`,
        sourceIndex,
        name: waypoint.name,
        description: waypoint.description,
        category: waypoint.category,
        distanceMeters: best.distanceMeters,
        lateralDistanceMeters: best.lateralDistanceMeters,
        sampleIndex: best.sampleIndex,
        elevationMeters: best.elevationMeters,
      });
    }
  }

  projected.sort(
    (a, b) =>
      a.distanceMeters - b.distanceMeters || a.sourceIndex - b.sourceIndex,
  );
  return projected;
}

function isValidTrackSample(value: unknown): value is TrackSample {
  if (typeof value !== "object" || value === null) return false;
  const sample = value as {
    distanceMeters?: unknown;
    elevationMeters?: unknown;
  };
  return (
    typeof sample.distanceMeters === "number" &&
    Number.isFinite(sample.distanceMeters) &&
    (sample.elevationMeters === null ||
      sample.elevationMeters === undefined ||
      (typeof sample.elevationMeters === "number" &&
        Number.isFinite(sample.elevationMeters)))
  );
}

/**
 * Validate raw track-data samples and segmentStarts from `/api/tracks/:id/data`
 * before projecting retained GPX waypoints onto the Elevation chart.
 */
export function projectChartWaypointsFromTrackData(
  geometry: TrackMultiLineString,
  waypoints: readonly TrackWaypoint[],
  data: unknown,
): ProjectedChartWaypoint[] {
  if (waypoints.length === 0 || typeof data !== "object" || data === null) {
    return [];
  }
  const { samples, segmentStarts } = data as {
    samples?: unknown;
    segmentStarts?: unknown;
  };
  if (
    !Array.isArray(samples) ||
    !Array.isArray(segmentStarts) ||
    samples.length === 0 ||
    segmentStarts.length === 0 ||
    !segmentStarts.every(
      (start): start is number =>
        typeof start === "number" &&
        Number.isInteger(start) &&
        start >= 0 &&
        start < samples.length,
    ) ||
    !samples.every(isValidTrackSample)
  ) {
    return [];
  }
  return projectTrackWaypointsToChart({
    geometry,
    samples,
    segmentStarts,
    waypoints,
  });
}

/** Return projected waypoints whose cumulative distance falls within [min, max]. */
export function filterChartWaypointsForSection(
  waypoints: readonly ProjectedChartWaypoint[],
  minDistanceMeters: number,
  maxDistanceMeters: number,
): ProjectedChartWaypoint[] {
  if (
    !Number.isFinite(minDistanceMeters) ||
    !Number.isFinite(maxDistanceMeters)
  ) {
    return [];
  }
  return waypoints.filter(
    (waypoint) =>
      waypoint.distanceMeters >= minDistanceMeters &&
      waypoint.distanceMeters <= maxDistanceMeters,
  );
}

function computeMeanDistance(
  members: readonly ProjectedChartWaypoint[],
): number {
  if (members.length === 1) return members[0].distanceMeters;
  let sum = 0;
  for (let i = 0; i < members.length; i++) {
    sum += members[i].distanceMeters;
  }
  return sum / members.length;
}

/**
 * Group projected waypoints horizontally in pixel space so no two resulting
 * cluster markers sit closer than `thresholdPx`.
 */
export function clusterChartWaypoints(
  waypoints: readonly ProjectedChartWaypoint[],
  options: ClusterChartWaypointsOptions,
): ChartWaypointCluster[] {
  const {
    minDistanceMeters,
    maxDistanceMeters,
    plotWidthPx,
    thresholdPx = DEFAULT_CLUSTER_THRESHOLD_PX,
  } = options;

  if (
    waypoints.length === 0 ||
    !Number.isFinite(minDistanceMeters) ||
    !Number.isFinite(maxDistanceMeters) ||
    !Number.isFinite(plotWidthPx) ||
    plotWidthPx <= 0 ||
    !Number.isFinite(thresholdPx) ||
    thresholdPx < 0
  ) {
    return [];
  }

  const sorted = waypoints
    .filter((waypoint) => Number.isFinite(waypoint.distanceMeters))
    .sort(
      (a, b) =>
        a.distanceMeters - b.distanceMeters || a.sourceIndex - b.sourceIndex,
    );
  if (sorted.length === 0) return [];

  const span = maxDistanceMeters - minDistanceMeters;
  const toPixelX = (distanceMeters: number): number => {
    if (span <= 0) return plotWidthPx / 2;
    const ratio = (distanceMeters - minDistanceMeters) / span;
    const clamped = ratio <= 0 ? 0 : ratio >= 1 ? 1 : ratio;
    return clamped * plotWidthPx;
  };

  type MutableCluster = {
    members: ProjectedChartWaypoint[];
    distanceMeters: number;
    pixelX: number;
  };

  const clusters: MutableCluster[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const waypoint = sorted[i];
    const waypointPixelX = toPixelX(waypoint.distanceMeters);
    const previous = clusters[clusters.length - 1];

    if (previous && waypointPixelX - previous.pixelX < thresholdPx) {
      previous.members.push(waypoint);
      previous.distanceMeters = computeMeanDistance(previous.members);
      previous.pixelX = toPixelX(previous.distanceMeters);
    } else {
      clusters.push({
        members: [waypoint],
        distanceMeters: waypoint.distanceMeters,
        pixelX: waypointPixelX,
      });
    }
  }

  // Merge any adjacent clusters whose recomputed centers fell within thresholdPx.
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < clusters.length - 1; i++) {
      if (clusters[i + 1].pixelX - clusters[i].pixelX < thresholdPx) {
        const combinedMembers = [
          ...clusters[i].members,
          ...clusters[i + 1].members,
        ];
        const distanceMeters = computeMeanDistance(combinedMembers);
        clusters.splice(i, 2, {
          members: combinedMembers,
          distanceMeters,
          pixelX: toPixelX(distanceMeters),
        });
        merged = true;
        break;
      }
    }
  }

  return clusters.map(({ members, distanceMeters, pixelX }) => {
    const first = members[0];
    const uniformCategory = members.every(
      (member) => member.category === first.category,
    );
    return {
      id:
        members.length === 1
          ? first.id
          : `cluster-${first.sourceIndex}-${members.length}`,
      distanceMeters,
      pixelX,
      category: uniformCategory ? first.category : "generic",
      sampleIndex: first.sampleIndex,
      waypoints: members,
    };
  });
}
