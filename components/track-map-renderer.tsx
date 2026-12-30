"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Map, {
  AttributionControl,
  Layer,
  Marker,
  Source,
  type MapRef,
  type MarkerInstance,
} from "react-map-gl/maplibre";
import { useTranslations } from "next-intl";
import type { Basemap } from "./use-basemap";
import { useBasemapLifecycle } from "./use-basemap-lifecycle";
import { PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { FlagCheckeredIcon } from "@phosphor-icons/react/dist/csr/FlagCheckered";
import { PlusIcon } from "@phosphor-icons/react/dist/csr/Plus";
import { MinusIcon } from "@phosphor-icons/react/dist/csr/Minus";
import { ArrowsOutIcon } from "@phosphor-icons/react/dist/csr/ArrowsOut";
import { ArrowsInIcon } from "@phosphor-icons/react/dist/csr/ArrowsIn";
import { CrosshairIcon } from "@phosphor-icons/react/dist/csr/Crosshair";
import { Button } from "./ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { TrackWaypoints } from "./track-waypoints";
import type {
  TrackMultiLineString as Geometry,
  TrackSample,
  TrackWaypoint,
} from "@/tracks/geometry";
import {
  projectTrackWaypointsToChart,
  type ProjectedChartWaypoint,
} from "@/tracks/chart-waypoints";
import { MapErrorToast } from "./map-error-toast";
import { MapFailure, MapLoading } from "./track-map-feedback";
import "maplibre-gl/dist/maplibre-gl.css";
import "./track-map.css";

import {
  prepareExplorePaths,
  prepareTrackEndpoints,
  readTrackGeometry,
  resolveTrackSamplePosition,
} from "@/tracks/explore-map";
import {
  useActiveTrackSampleIndex,
  useTrackHighlightStore,
} from "./track-highlight-context";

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

function projectChartWaypointsFromTrackData(
  geometry: Geometry,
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

function DecorativeHighlightMarker({
  position,
  sampleIndex,
}: {
  position: readonly [number, number];
  sampleIndex: number;
}) {
  const markerRef = useRef<MarkerInstance>(null);

  // MapLibre's Marker.addTo() runs in react-map-gl's child effect and sets
  // role="button" and aria-label="Map marker" on the outer wrapper. Co-locating
  // this effect on a wrapper with the same mount lifecycle as Marker ensures it
  // runs after addTo() on both initial mount and Strict Mode remounts.
  useEffect(() => {
    const element = markerRef.current?.getElement();
    if (!element) return;
    element.setAttribute("aria-hidden", "true");
    element.removeAttribute("role");
    element.removeAttribute("aria-label");
    element.removeAttribute("tabindex");
  }, []);

  return (
    <Marker
      ref={markerRef}
      longitude={position[0]}
      latitude={position[1]}
      anchor="center"
      className="pointer-events-none"
    >
      <span
        aria-hidden="true"
        data-testid="elevation-hover-marker"
        data-sample-index={sampleIndex}
        className="block size-4 rounded-full border-2 border-(--recorded-path-outline) bg-(--recorded-path-highlight) shadow-[0_0_0_2px_var(--recorded-path-highlight-halo)]"
      />
    </Marker>
  );
}

function TrackHighlightMarker({ geometry }: { geometry: Geometry }) {
  const sampleIndex = useActiveTrackSampleIndex();
  if (sampleIndex === null) return null;
  const position = resolveTrackSamplePosition(geometry, sampleIndex);
  if (!position || Math.abs(position[1]) > 85.051129) return null;
  return (
    <DecorativeHighlightMarker position={position} sampleIndex={sampleIndex} />
  );
}

export default function TrackMapRenderer({ id }: { id: string }) {
  const t = useTranslations("Tracks.map");
  const highlightStore = useTrackHighlightStore();
  const [waypoints, setWaypoints] = useState<TrackWaypoint[]>([]);
  const [geometry, setGeometry] = useState<Geometry | null>(null);
  const [failed, setFailed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const lifecycle = useBasemapLifecycle("details", !!geometry && !failed);
  const { basemap, loaded, switching, failure: basemapFailed } = lifecycle;
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapRef>(null);
  const contextCanvas = useRef<HTMLCanvasElement | null>(null);
  const contextLost = useCallback(() => setFailed(true), []);
  useLayoutEffect(
    () => () => {
      contextCanvas.current?.removeEventListener(
        "webglcontextlost",
        contextLost,
      );
      // Activity retains hidden routes. Clear private snapshots synchronously;
      // the request effect reauthorizes when this route becomes visible again.
      setGeometry(null);
      setWaypoints([]);
      setFailed(false);
      highlightStore?.setChartWaypoints([]);
    },
    [contextLost, highlightStore, id],
  );
  const path = useMemo(() => {
    if (!geometry) return null;
    const page = prepareExplorePaths([{ id, geometry }]);
    return { ...page, geometry: page.paths[0].geometry, bounds: page.bounds! };
  }, [geometry, id]);
  // MapLibre needs concrete CSS colors, not var() expressions. These shared
  // basemap-overlay tokens deliberately remain constant across UI themes.
  const colors = useMemo(() => {
    const style = getComputedStyle(document.documentElement);
    return {
      path: style.getPropertyValue("--recorded-path").trim(),
      outline: style.getPropertyValue("--recorded-path-outline").trim(),
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20_000);
    let disposed = false;
    fetch(`/api/tracks/${id}/data`, {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw Error("Map unavailable");
        return response.json();
      })
      .then((data) => {
        if (!disposed) {
          const nextGeometry = readTrackGeometry(data);
          const nextWaypoints: TrackWaypoint[] = Array.isArray(data?.waypoints)
            ? data.waypoints
            : [];
          setGeometry(nextGeometry);
          setWaypoints(nextWaypoints);
          if (highlightStore) {
            highlightStore.setChartWaypoints(
              projectChartWaypointsFromTrackData(
                nextGeometry,
                nextWaypoints,
                data,
              ),
            );
          }
        }
      })
      .catch(() => {
        if (!disposed) {
          setFailed(true);
          highlightStore?.setChartWaypoints([]);
        }
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      disposed = true;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [highlightStore, id]);

  useEffect(() => {
    const change = () =>
      setFullscreen(document.fullscreenElement === container.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  const fit = useCallback(() => {
    if (path)
      map.current?.fitBounds(path.bounds, {
        padding: 64,
        maxZoom: 16,
        duration: 0,
      });
  }, [path]);

  if (failed || lifecycle.fatal) return <MapFailure />;
  if (!path) return <MapLoading />;
  const singleSegment = path.geometry.coordinates.length === 1;
  // Bypass cooperation only while a wheel event reaches MapLibre. Restoring
  // it on bubble keeps the two-finger touch guard, including hybrid devices.
  return (
    <div
      ref={container}
      className="track-map relative h-[24rem] w-full overflow-hidden rounded-xl border border-border/60 bg-background sm:h-[28rem] lg:h-[32rem]"
      aria-busy={!loaded || switching}
      onWheelCapture={() => map.current?.getMap().cooperativeGestures.disable()}
      onWheel={() => map.current?.getMap().cooperativeGestures.enable()}
    >
      <div className="pointer-events-none absolute top-2 left-2 z-(--z-sticky) flex max-w-[calc(100%-5rem)] flex-col items-start gap-2">
        <div className="pointer-events-auto max-w-full rounded-lg border border-border/80 bg-popover/95 p-1.5 text-sm text-popover-foreground shadow-sm backdrop-blur-xs">
          <Select<Basemap>
            value={basemap}
            disabled={!loaded}
            onValueChange={(value) => {
              if (value != null) lifecycle.select(value);
            }}
          >
            <SelectTrigger
              className="min-h-11 w-full"
              aria-label={t("basemap")}
            >
              <SelectValue>{t(basemap)}</SelectValue>
            </SelectTrigger>
            <SelectContent
              align="start"
              alignItemWithTrigger={false}
              container={fullscreen ? container : undefined}
            >
              <SelectItem value="street">{t("street")}</SelectItem>
              <SelectItem value="outdoor">{t("outdoor")}</SelectItem>
              <SelectItem value="dark">{t("dark")}</SelectItem>
              <SelectItem value="topographic">{t("topographic")}</SelectItem>
              {process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN && (
                <SelectItem value="satellite">{t("satellite")}</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
        {(!loaded || switching) && (
          <p
            role="status"
            className="pointer-events-auto rounded-lg border border-border/80 bg-popover/95 px-3 py-1.5 text-xs font-medium text-popover-foreground shadow-sm backdrop-blur-xs"
          >
            {t("loading")}
          </p>
        )}
        {path.polar && (
          <p className="pointer-events-auto rounded-lg border border-border/80 bg-popover/95 px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm backdrop-blur-xs">
            {t("polar")}
          </p>
        )}
      </div>
      <Map
        ref={map}
        initialViewState={{
          bounds: path.bounds,
          fitBoundsOptions: { padding: 64, maxZoom: 16 },
        }}
        {...lifecycle.mapProps}
        attributionControl={false}
        scrollZoom
        cooperativeGestures
        dragRotate={false}
        touchPitch={false}
        maxPitch={0}
        canvasContextAttributes={{ preserveDrawingBuffer: false }}
        locale={{
          "Map.Title": t("canvas"),
          "CooperativeGesturesHandler.WindowsHelpText": t("gesture"),
          "CooperativeGesturesHandler.MacHelpText": t("gesture"),
          "CooperativeGesturesHandler.MobileHelpText": t("gesture"),
        }}
        onLoad={() => {
          map.current?.getMap().touchZoomRotate.disableRotation();
          map.current?.getMap().keyboard.disableRotation();
          contextCanvas.current = map.current?.getCanvas() ?? null;
          contextCanvas.current?.addEventListener(
            "webglcontextlost",
            contextLost,
          );
          fit();
          lifecycle.mapProps.onLoad();
        }}
        onError={(event) => {
          if ("sourceId" in event && event.sourceId === "recorded-path")
            setFailed(true);
          else lifecycle.mapProps.onError(event);
        }}
      >
        <Source
          id="recorded-path"
          type="geojson"
          data={{ type: "Feature", properties: {}, geometry: path.geometry }}
          tolerance={0}
        >
          <Layer
            id="recorded-path-outline"
            type="line"
            paint={{ "line-color": colors.outline, "line-width": 7 }}
          />
          <Layer
            id="recorded-path-line"
            type="line"
            paint={{ "line-color": colors.path, "line-width": 4 }}
          />
        </Source>
        <TrackHighlightMarker geometry={path.geometry} />
        <TrackWaypoints
          key={id}
          waypoints={waypoints}
          original={geometry!}
          endpoints={prepareTrackEndpoints(geometry!, path.geometry)}
          referenceLongitude={(path.bounds[0][0] + path.bounds[1][0]) / 2}
          singleSegment={singleSegment}
        >
          {(endpoints) =>
            endpoints.map(({ position, endpoints }) => {
              const labels = endpoints.map(({ segment, kind }) =>
                singleSegment
                  ? t(kind)
                  : t("segmentEndpoint", { segment, endpoint: t(kind) }),
              );
              const badge = (
                <span
                  aria-hidden="true"
                  className="flex h-8 min-w-8 shrink-0 items-center justify-center gap-1 rounded-full border-2 border-(--recorded-path) bg-(--recorded-path-outline) p-1 text-xs font-semibold text-(--recorded-path) shadow-sm"
                >
                  {endpoints.some((endpoint) => endpoint.kind !== "end") && (
                    <PlayIcon className="size-5 shrink-0" aria-hidden="true" />
                  )}
                  {endpoints.some((endpoint) => endpoint.kind !== "start") && (
                    <FlagCheckeredIcon
                      className="size-5 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {!singleSegment && (
                    <span className="tabular-nums">
                      {endpoints[0].segment}
                      {endpoints.length > 1 ? "+" : ""}
                    </span>
                  )}
                </span>
              );
              return (
                <Marker
                  key={position.join(",")}
                  longitude={position[0]}
                  latitude={position[1]}
                  anchor="bottom"
                  className="has-[details[open]]:z-(--z-sticky)"
                >
                  {singleSegment ? (
                    <div
                      role="img"
                      aria-label={labels.join("; ")}
                      className="flex size-11 items-center justify-center"
                    >
                      {badge}
                    </div>
                  ) : (
                    <details
                      name={`track-endpoints-${id}`}
                      className="relative"
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.currentTarget.open = false;
                          event.currentTarget.querySelector("summary")?.focus();
                        }
                      }}
                    >
                      <summary
                        aria-label={labels.join("; ")}
                        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-md transition-transform duration-200 ease-out hover:scale-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden"
                      >
                        {badge}
                      </summary>
                      <ul
                        className="absolute bottom-full left-1/2 z-(--z-sticky) max-h-48 w-max max-w-52 -translate-x-1/2 overflow-y-auto rounded-lg border border-border/80 bg-popover/95 px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm backdrop-blur-xs"
                        tabIndex={0}
                      >
                        {labels.map((label) => (
                          <li key={label}>{label}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </Marker>
              );
            })
          }
        </TrackWaypoints>
        <AttributionControl compact={false} />
      </Map>
      <div
        className="absolute top-2 right-2 z-(--z-sticky) flex flex-col gap-1 rounded-lg border border-border/80 bg-popover/95 p-1 shadow-sm backdrop-blur-xs"
        role="group"
        aria-label={t("controls")}
      >
        <Button
          size="icon"
          variant="outline"
          className="size-11"
          aria-label={t("zoomIn")}
          onClick={() => map.current?.zoomIn({ duration: 0 })}
        >
          <PlusIcon aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="size-11"
          aria-label={t("zoomOut")}
          onClick={() => map.current?.zoomOut({ duration: 0 })}
        >
          <MinusIcon aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="size-11"
          aria-label={t("fit")}
          onClick={fit}
        >
          <CrosshairIcon aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="size-11"
          aria-label={fullscreen ? t("exitFullscreen") : t("fullscreen")}
          onClick={async () => {
            try {
              if (document.fullscreenElement) await document.exitFullscreen();
              else await container.current?.requestFullscreen();
            } catch {
              /* Unsupported fullscreen does not disable the map. */
            }
          }}
        >
          {fullscreen ? (
            <ArrowsInIcon aria-hidden="true" />
          ) : (
            <ArrowsOutIcon aria-hidden="true" />
          )}
        </Button>
      </div>
      {basemapFailed !== null && (
        <MapErrorToast
          key={basemapFailed}
          message={t(
            basemap === "dark"
              ? "darkFailure"
              : basemap === "topographic"
                ? "topographicFailure"
                : basemap === "satellite"
                  ? "satelliteFailure"
                  : "outdoorFailure",
          )}
        />
      )}
    </div>
  );
}
