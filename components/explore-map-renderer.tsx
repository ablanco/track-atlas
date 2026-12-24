"use client";

import {
  Fragment,
  type CSSProperties,
  type ReactNode,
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
} from "react-map-gl/maplibre";
import { useTranslations } from "next-intl";
import { PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { FlagCheckeredIcon } from "@phosphor-icons/react/dist/csr/FlagCheckered";
import { PlusIcon } from "@phosphor-icons/react/dist/csr/Plus";
import { MinusIcon } from "@phosphor-icons/react/dist/csr/Minus";
import { ArrowUpIcon } from "@phosphor-icons/react/dist/csr/ArrowUp";
import { CrosshairIcon } from "@phosphor-icons/react/dist/csr/Crosshair";
import { InfoIcon } from "@phosphor-icons/react/dist/csr/Info";
import { exploreDrawingGeometry } from "@/tracks/explore-spatial-geometry";
import { parseExploreFilters } from "@/tracks/explore-query";
import type {
  ExploreDrawing,
  ExplorePosition,
  ExploreMapProps,
} from "@/tracks/explore-types";
import {
  prepareExplorePaths,
  readExploreGeometry,
  type ExploreGeometry,
} from "@/tracks/explore-map";
import type { Basemap } from "./use-basemap";
import { useBasemapLifecycle } from "./use-basemap-lifecycle";
import { Button } from "./ui/button";
import { Alert, AlertDescription } from "./ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { MapErrorToast } from "./map-error-toast";
import { ExploreMapFailure } from "./explore-map-feedback";
import "maplibre-gl/dist/maplibre-gl.css";
import "./track-map.css";

const normalizeLongitude = (longitude: number) =>
  ((((longitude + 180) % 360) + 360) % 360) - 180;

function validateDrawing(drawing: ExploreDrawing) {
  return parseExploreFilters(
    new URLSearchParams({
      drawMode: drawing.mode,
      drawStart: drawing.start.join(","),
      drawEnd: drawing.end.join(","),
      corridorKm: String(drawing.corridorKm),
    }),
  ).drawing!;
}

export default function ExploreMapRenderer({
  controls,
  tracks,
  selectedId,
  highlightedId,
  onSelect,
  onStatus,
  retry,
  spatial,
  drawRequest,
  onDrawing,
  onPlacementMode,
  onViewport,
}: ExploreMapProps & { controls?: ReactNode }) {
  const t = useTranslations("ExploreMap");
  const spatialText = useTranslations("ExploreSpatial");
  const restoreKey = spatial?.restoreKey ?? 0;
  const [placement, setPlacement] = useState<{
    restoreKey: number;
    mode: ExploreDrawing["mode"];
    start: ExplorePosition | null;
  } | null>(null);
  if (placement && placement.restoreKey !== restoreKey) setPlacement(null);
  const [hadDrawing, setHadDrawing] = useState(!!spatial?.drawing);
  if (hadDrawing !== !!spatial?.drawing) {
    setHadDrawing(!!spatial?.drawing);
    if (!spatial?.drawing) setPlacement(null);
  }
  const [invalidDrawing, setInvalidDrawing] = useState(false);
  const [keyboardPlacement, setKeyboardPlacement] = useState(false);
  const [previewEnd, setPreviewEnd] = useState<ExplorePosition | null>(null);
  const pointerType = useRef("mouse");
  // Keep a navigation gesture from becoming an endpoint (including multi-touch).
  const pointers = useRef(new Set<number>());
  const gesture = useRef({ x: 0, y: 0, moved: false });
  useEffect(() => {
    const activePointers = pointers.current;
    const release = (event: PointerEvent) => {
      activePointers.delete(event.pointerId);
    };
    const cancel = () => {
      activePointers.clear();
      gesture.current.moved = true;
    };
    // A drag may end outside the map or browser window.
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("blur", cancel);
      activePointers.clear();
    };
  }, []);
  const consumedRequest = useRef<number | undefined>(undefined);
  const requestId = drawRequest?.id;
  const requestMode = drawRequest?.mode;
  const placementMode = placement?.mode ?? null;
  useEffect(() => {
    if (consumedRequest.current !== undefined) onPlacementMode?.(placementMode);
  }, [placementMode, onPlacementMode]);
  useEffect(() => {
    if (!placement) return;
    const cancel = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        document.querySelector("[data-explorer-footer-panel]")
      )
        return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (keyboardPlacement) map.current?.getCanvas().focus();
        setPlacement(null);
        setPreviewEnd(null);
        setInvalidDrawing(false);
      }
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [placement, keyboardPlacement]);
  const place = (position: ExplorePosition) => {
    if (!placement) return;
    setPreviewEnd(null);
    const point: ExplorePosition = [
      normalizeLongitude(position[0]),
      position[1],
    ];
    if (!placement.start) {
      setPlacement({ ...placement, start: point });
      return;
    }
    const drawing: ExploreDrawing = {
      mode: placement.mode,
      start: placement.start,
      end: point,
      corridorKm: spatial?.drawing?.corridorKm ?? 1,
    };
    try {
      const validated = validateDrawing(drawing);
      onDrawing?.(validated);
      if (keyboardPlacement) map.current?.getCanvas().focus();
      setPlacement(null);
      setInvalidDrawing(false);
    } catch {
      setInvalidDrawing(true);
    }
  };
  const shared = useTranslations("Tracks.map");
  const drawing = spatial?.drawing;
  const drawingGeometry = useMemo(
    () => (drawing ? exploreDrawingGeometry(drawing) : null),
    [drawing],
  );
  const previewGeometry = useMemo(() => {
    if (!placement?.start || !previewEnd || keyboardPlacement) return null;
    try {
      return exploreDrawingGeometry(
        validateDrawing({
          mode: placement.mode,
          start: placement.start,
          end: previewEnd,
          corridorKm: drawing?.corridorKm ?? 1,
        }),
        { maxSegments: 256 },
      );
    } catch {
      // Coincident/antipodal hover positions have no drawable path.
      return null;
    }
  }, [placement, previewEnd, keyboardPlacement, drawing]);
  const lifecycle = useBasemapLifecycle("explorer");
  const { basemap, loaded, switching, failure: basemapFailed } = lifecycle;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (
      loaded &&
      requestId !== undefined &&
      requestMode &&
      consumedRequest.current !== requestId
    ) {
      consumedRequest.current = requestId;
      setPlacement((current) =>
        current && current.mode !== requestMode
          ? { ...current, mode: requestMode }
          : { restoreKey, mode: requestMode, start: null },
      );
      setPreviewEnd(null);
      setInvalidDrawing(false);
    }
  }, [requestId, requestMode, restoreKey, loaded]);

  const [cache, setCache] = useState<{
    key: string;
    geometries: Record<string, ExploreGeometry>;
    anchor?: number;
  } | null>(null);
  const [chooser, setChooser] = useState<{ key: string; ids: string[] } | null>(
    null,
  );
  const map = useRef<MapRef>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const contextLost = useCallback(() => setFailed(true), []);
  const container = useRef<HTMLDivElement>(null);
  const manualCamera = useRef(false);
  const intentionalMovement = useRef(false);
  const spatialActive = !!(spatial?.viewport || spatial?.drawing);
  const spatialRef = useRef(spatial);
  useLayoutEffect(() => {
    spatialRef.current = spatial;
  }, [spatial]);
  useEffect(() => {
    if (!loaded) return;
    const saved = spatialRef.current;
    intentionalMovement.current = false;
    if (saved?.viewport) {
      const { west, south, east, north } = saved.viewport;
      map.current?.fitBounds(
        [
          [west, Math.max(-85.051129, Math.min(85.051129, south))],
          [
            east < west ? east + 360 : east,
            Math.max(-85.051129, Math.min(85.051129, north)),
          ],
        ],
        { padding: 0, duration: 0 },
      );
    } else if (saved?.drawing) {
      map.current?.fitBounds(exploreDrawingGeometry(saved.drawing).bounds, {
        padding: 64,
        maxZoom: 16,
        duration: 0,
      });
    }
  }, [loaded, restoreKey]);
  const reportViewport = (intentional: boolean) => {
    const bounds = map.current?.getBounds();
    if (!bounds) return;
    const round = (v: number) => Math.round(v * 1e6) / 1e6;
    const normalize = (v: number) => round(normalizeLongitude(v));
    const world = bounds.getEast() - bounds.getWest() >= 360;
    const viewport = {
      west: world ? -180 : normalize(bounds.getWest()),
      east: world ? 180 : normalize(bounds.getEast()),
      south: round(Math.max(-90, bounds.getSouth())),
      north: round(Math.min(90, bounds.getNorth())),
    };
    if (viewport.west !== viewport.east && viewport.south < viewport.north)
      onViewport?.(viewport, intentional);
  };
  const fetchOne = useRef<(id: string) => void>(() => {});
  const status = useRef(onStatus);
  const resultKey = JSON.stringify(tracks.map((track) => track.id));
  useLayoutEffect(() => {
    status.current = onStatus;
  }, [onStatus]);

  // Activity cleanup and generation cancellation protect retained private views.
  useLayoutEffect(() => {
    const ids: string[] = JSON.parse(resultKey);
    const jobs = new globalThis.Map<
      string,
      { controller: AbortController; timeout: ReturnType<typeof setTimeout> }
    >();
    let disposed = false;
    manualCamera.current = false;
    const request = (id: string) => {
      if (!ids.includes(id) || disposed) return;
      const old = jobs.get(id);
      if (old) {
        old.controller.abort();
        clearTimeout(old.timeout);
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);
      const job = { controller, timeout };
      jobs.set(id, job);
      setCache((current) => {
        const geometries =
          current?.key === resultKey ? { ...current.geometries } : {};
        delete geometries[id];
        return {
          key: resultKey,
          geometries,
          anchor: current?.key === resultKey ? current.anchor : undefined,
        };
      });
      status.current(id, "loading");
      fetch(`/api/tracks/${encodeURIComponent(id)}/explore-geometry`, {
        cache: "no-store",
        credentials: "same-origin",
        signal: controller.signal,
      })
        .then((response) => {
          if (!response.ok) throw Error("Geometry unavailable");
          return response.json();
        })
        .then((data) => {
          const geometry = readExploreGeometry(data);
          if (disposed || jobs.get(id) !== job) return;
          setCache((current) => ({
            key: resultKey,
            anchor:
              (current?.key === resultKey ? current.anchor : undefined) ??
              geometry.coordinates[0][0][0],
            geometries: {
              ...(current?.key === resultKey ? current.geometries : {}),
              [id]: geometry,
            },
          }));
          status.current(id, "ready");
        })
        .catch(() => {
          if (!disposed && jobs.get(id) === job) status.current(id, "error");
        })
        .finally(() => {
          clearTimeout(timeout);
        });
    };
    fetchOne.current = request;
    ids.forEach(request);
    return () => {
      disposed = true;
      jobs.forEach(({ controller, timeout }) => {
        controller.abort();
        clearTimeout(timeout);
      });
      fetchOne.current = () => {};
      setCache(null);
      setChooser(null);
    };
  }, [resultKey]);

  const retryId = retry?.id;
  const retryAttempt = retry?.attempt;
  useEffect(() => {
    if (retryId) fetchOne.current(retryId);
  }, [retryId, retryAttempt]);
  const page = useMemo(
    () =>
      prepareExplorePaths(
        tracks.flatMap((track) => {
          const geometry =
            cache?.key === resultKey ? cache.geometries[track.id] : undefined;
          return geometry && track.shown !== false
            ? [{ id: track.id, geometry }]
            : [];
        }),
        cache?.key === resultKey ? cache.anchor : undefined,
      ),
    [tracks, cache, resultKey],
  );
  useEffect(() => {
    const instance = map.current?.getMap();
    for (const id of [selectedId, highlightedId]) {
      if (!id) continue;
      for (const layer of [`explore-outline-${id}`, `explore-line-${id}`]) {
        if (instance?.getLayer(layer)) instance.moveLayer(layer);
      }
    }
  }, [selectedId, highlightedId, page, basemap, loaded]);
  // Display changes freeze automatic fitting, including geometry arriving later.
  // The authorized result generation above resets this for a new result page.
  const displayKey = JSON.stringify(
    tracks.map((track) => track.shown !== false),
  );
  const displayGeneration = useRef({ resultKey, displayKey });
  useLayoutEffect(() => {
    if (
      displayGeneration.current.resultKey === resultKey &&
      displayGeneration.current.displayKey !== displayKey
    )
      manualCamera.current = true;
    displayGeneration.current = { resultKey, displayKey };
  }, [resultKey, displayKey]);
  // Equal result geometry must not refit after parent camera-state updates.
  const west = page.bounds?.[0][0];
  const south = page.bounds?.[0][1];
  const east = page.bounds?.[1][0];
  const north = page.bounds?.[1][1];
  const fit = useCallback(() => {
    if (
      west !== undefined &&
      south !== undefined &&
      east !== undefined &&
      north !== undefined
    )
      map.current?.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        {
          padding: 64,
          maxZoom: 16,
          duration: 0,
        },
      );
  }, [west, south, east, north]);
  useEffect(() => {
    if (loaded && !manualCamera.current && !spatialActive) fit();
  }, [fit, loaded, spatialActive]);

  // Resize also when the mobile List/Map switch reveals the retained map.
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(() => map.current?.resize());
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    return () => {
      canvas.current?.removeEventListener("webglcontextlost", contextLost);
      setPlacement(null);
      setInvalidDrawing(false);
      setFailed(false);
    };
  }, [contextLost]);

  const css = getComputedStyle(document.documentElement);
  const resolveColor = (color: string) => {
    const token = /^var\((--[\w-]+)\)$/.exec(color);
    return token ? css.getPropertyValue(token[1]).trim() : color;
  };
  const outline = css.getPropertyValue("--recorded-path-outline").trim();
  const pathIds = page.paths.map((path) => `explore-line-${path.id}`);
  const choices =
    chooser?.key === resultKey
      ? tracks.filter(
          (track) => track.shown !== false && chooser.ids.includes(track.id),
        )
      : [];
  if (failed) return <ExploreMapFailure controls={controls} />;
  return (
    <div
      ref={container}
      className="track-map relative h-full min-h-80 w-full overflow-hidden bg-background"
      onKeyDownCapture={(event) => {
        if (event.key !== "Escape") {
          setKeyboardPlacement(true);
          setPreviewEnd(null);
        }
      }}
      onPointerDownCapture={(event) => {
        // Clicking a revealed keyboard placement button must not remove it
        // before its click handler runs.
        if (!(event.target as Element).closest("[data-center-placement]"))
          setKeyboardPlacement(false);
        pointerType.current = event.pointerType;
        setPreviewEnd(null);
        if ((event.target as Element).tagName !== "CANVAS") return;
        if (!pointers.current.size)
          gesture.current = {
            x: event.clientX,
            y: event.clientY,
            moved: false,
          };
        pointers.current.add(event.pointerId);
        if (pointers.current.size > 1) gesture.current.moved = true;
      }}
      onPointerMoveCapture={(event) => {
        if (!pointers.current.size) pointerType.current = event.pointerType;
        if (
          keyboardPlacement &&
          event.pointerType !== "touch" &&
          (event.target as Element).tagName === "CANVAS"
        ) {
          if (document.activeElement?.hasAttribute("data-center-placement"))
            map.current?.getCanvas().focus();
          setKeyboardPlacement(false);
        }
        if (
          pointers.current.has(event.pointerId) &&
          Math.hypot(
            event.clientX - gesture.current.x,
            event.clientY - gesture.current.y,
          ) > 3
        )
          gesture.current.moved = true;
      }}
      onPointerUpCapture={(event) => pointers.current.delete(event.pointerId)}
      onPointerCancelCapture={(event) => {
        pointers.current.delete(event.pointerId);
        gesture.current.moved = true;
      }}
      onWheelCapture={() => map.current?.getMap().cooperativeGestures.disable()}
      onWheel={() => map.current?.getMap().cooperativeGestures.enable()}
    >
      <Map
        ref={map}
        initialViewState={{ longitude: 0, latitude: 25, zoom: 1 }}
        {...lifecycle.mapProps}
        attributionControl={false}
        doubleClickZoom={!placement}
        scrollZoom
        cooperativeGestures
        dragRotate={false}
        touchPitch={false}
        maxPitch={0}
        canvasContextAttributes={{ preserveDrawingBuffer: false }}
        locale={{
          "Map.Title": t("title"),
          "CooperativeGesturesHandler.WindowsHelpText": shared("gesture"),
          "CooperativeGesturesHandler.MacHelpText": shared("gesture"),
          "CooperativeGesturesHandler.MobileHelpText": shared("gesture"),
        }}
        interactiveLayerIds={pathIds}
        onMouseMove={(event) => {
          if (
            placement?.start &&
            pointerType.current !== "touch" &&
            !pointers.current.size
          )
            setPreviewEnd([
              normalizeLongitude(event.lngLat.lng),
              event.lngLat.lat,
            ]);
        }}
        onMouseLeave={() => setPreviewEnd(null)}
        onMoveStart={(event) => {
          setPreviewEnd(null);
          if (event.originalEvent) {
            manualCamera.current = true;
            intentionalMovement.current = true;
          }
        }}
        onMoveEnd={() => {
          reportViewport(intentionalMovement.current);
          intentionalMovement.current = false;
        }}
        onClick={(event) => {
          if (placement) {
            if (gesture.current.moved) return;
            place([event.lngLat.lng, event.lngLat.lat]);
            return;
          }
          const ids = [
            ...new Set(
              event.features
                ?.map((feature) => String(feature.properties?.id))
                .filter((id) =>
                  tracks.some(
                    (track) => track.id === id && track.shown !== false,
                  ),
                ) ?? [],
            ),
          ];
          if (ids.length === 1) onSelect(ids[0]);
          else if (ids.length > 1) setChooser({ key: resultKey, ids });
        }}
        onLoad={() => {
          const instance = map.current?.getMap();
          instance?.touchZoomRotate.disableRotation();
          instance?.keyboard.disableRotation();
          canvas.current = map.current?.getCanvas() ?? null;
          canvas.current?.addEventListener("webglcontextlost", contextLost, {
            once: true,
          });
          lifecycle.mapProps.onLoad();
          reportViewport(false);
        }}
        onError={(event) => {
          const source = "sourceId" in event ? event.sourceId : undefined;
          if (
            typeof source === "string" &&
            source.startsWith("explore-path-")
          ) {
            status.current(source.slice("explore-path-".length), "error");
            return;
          }
          lifecycle.mapProps.onError(event);
        }}
      >
        {[
          { geometry: drawingGeometry, mode: drawing?.mode, preview: false },
          { geometry: previewGeometry, mode: placement?.mode, preview: true },
        ].map(
          ({ geometry, mode, preview }) =>
            geometry && (
              <Fragment key={preview ? "preview" : "committed"}>
                <Source
                  id={`explore-spatial-${preview ? "preview-" : ""}corridor`}
                  type="geojson"
                  data={{
                    type: "Feature",
                    properties: {},
                    geometry: {
                      type: "Polygon",
                      coordinates: [geometry.corridor],
                    },
                  }}
                >
                  <Layer
                    id={`explore-spatial-${preview ? "preview-" : ""}fill`}
                    type="fill"
                    paint={{
                      "fill-color": resolveColor("var(--recorded-path)"),
                      "fill-opacity": preview ? 0.12 : 0.18,
                    }}
                  />
                  <Layer
                    id={`explore-spatial-${preview ? "preview-" : ""}border`}
                    type="line"
                    paint={{
                      "line-color": resolveColor("var(--recorded-path)"),
                      "line-width": 2,
                    }}
                  />
                </Source>
                <Source
                  id={`explore-spatial-${preview ? "preview-" : ""}drawing`}
                  type="geojson"
                  data={{
                    type: "Feature",
                    properties: {},
                    geometry: {
                      type: "LineString",
                      coordinates: geometry.line,
                    },
                  }}
                >
                  <Layer
                    id={`explore-spatial-${preview ? "preview-" : ""}line`}
                    type="line"
                    paint={{ "line-color": outline, "line-width": 7 }}
                  />
                  <Layer
                    id={`explore-spatial-${preview ? "preview-" : ""}center`}
                    type="line"
                    paint={{
                      "line-color": resolveColor("var(--recorded-path)"),
                      "line-width": 3,
                    }}
                  />
                </Source>
                {[
                  geometry.line[0],
                  geometry.line[geometry.line.length - 1],
                ].map(
                  (position, i) =>
                    (!preview || i === 1) && (
                      <Marker
                        className="pointer-events-none"
                        key={i}
                        longitude={position[0]}
                        latitude={position[1]}
                        ref={(marker) => {
                          if (!marker) return;
                          const element = marker.getElement();
                          if (preview) {
                            element.setAttribute("aria-hidden", "true");
                            element.removeAttribute("role");
                            element.removeAttribute("aria-label");
                            element.removeAttribute("tabindex");
                            return;
                          }
                          element.setAttribute("role", "img");
                          element.setAttribute(
                            "aria-label",
                            spatialText(i ? "drawingEnd" : "drawingStart"),
                          );
                          element.removeAttribute("tabindex");
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center gap-0.5 rounded-full border-2 border-primary bg-background px-2 py-0.5 text-xs font-bold text-foreground shadow-sm"
                        >
                          {i ? "B" : "A"}
                          {i === 1 && mode === "arrow" && (
                            <ArrowUpIcon
                              aria-hidden="true"
                              className="size-3.5"
                              style={{
                                transform: `rotate(${geometry.finalAzimuth}deg)`,
                              }}
                            />
                          )}
                        </span>
                      </Marker>
                    ),
                )}
              </Fragment>
            ),
        )}
        {placement?.start && (
          <Marker
            className="pointer-events-none"
            ref={(marker) => {
              if (!marker) return;
              const element = marker.getElement();
              element.setAttribute("aria-hidden", "true");
              element.removeAttribute("role");
              element.removeAttribute("aria-label");
              element.removeAttribute("tabindex");
            }}
            longitude={placement.start[0]}
            latitude={Math.max(
              -85.051129,
              Math.min(85.051129, placement.start[1]),
            )}
          >
            <span
              aria-hidden="true"
              className="inline-flex items-center rounded-full border-2 border-primary bg-background px-2 py-0.5 text-xs font-bold text-foreground shadow-sm"
            >
              A
            </span>
          </Marker>
        )}
        {page.paths.map((path) => {
          const track = tracks.find((track) => track.id === path.id)!;
          const selected = selectedId === track.id;
          const highlighted = highlightedId === track.id;
          const color = resolveColor(track.color);
          const first = path.geometry.coordinates[0][0];
          const last = path.geometry.coordinates.at(-1)!.at(-1)!;
          return (
            <Source
              key={track.id}
              id={`explore-path-${track.id}`}
              type="geojson"
              tolerance={0}
              data={{
                type: "Feature",
                properties: { id: track.id },
                geometry: path.geometry,
              }}
            >
              <Layer
                id={`explore-outline-${track.id}`}
                type="line"
                paint={{
                  "line-color": outline,
                  "line-width": selected || highlighted ? 11 : 7,
                }}
              />
              <Layer
                id={`explore-line-${track.id}`}
                type="line"
                paint={{
                  "line-color": color,
                  "line-width": selected || highlighted ? 7 : 4,
                }}
              />
              {(["start", "end"] as const).map((endpoint) => {
                const position = endpoint === "start" ? first : last;
                const Icon =
                  endpoint === "start" ? PlayIcon : FlagCheckeredIcon;
                return (
                  <Marker
                    key={endpoint}
                    ref={(marker) => {
                      if (marker) {
                        marker.getElement().removeAttribute("role");
                        marker.getElement().removeAttribute("tabindex");
                      }
                    }}
                    longitude={position[0]}
                    latitude={Math.max(
                      -85.051129,
                      Math.min(85.051129, position[1]),
                    )}
                    anchor={endpoint === "start" ? "right" : "left"}
                  >
                    <button
                      type="button"
                      disabled={!!placement}
                      className={`relative flex size-8 items-center justify-center rounded-full border-2 border-(--marker-color) bg-background text-(--marker-color) shadow-sm transition-transform duration-200 ease-out enabled:hover:scale-110 enabled:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring after:absolute after:-inset-1.5 ${
                        selected || highlighted
                          ? "ring-3 ring-(--marker-color)"
                          : ""
                      }`}
                      style={{ "--marker-color": color } as CSSProperties}
                      aria-pressed={selected}
                      aria-label={`${t("select", { name: track.name })}: ${shared(endpoint)}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect(track.id);
                      }}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </button>
                  </Marker>
                );
              })}
            </Source>
          );
        })}
        <AttributionControl compact={false} />
      </Map>
      {placement && (
        <>
          {keyboardPlacement && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-background/70 p-2 text-xl"
            >
              <CrosshairIcon className="size-6" aria-hidden="true" />
            </span>
          )}
          <Alert
            variant="info"
            role="status"
            className="absolute bottom-[var(--explorer-footer-clearance,0.5rem)] left-2 z-(--z-sticky) w-fit max-w-[calc(100%-1rem)] shadow-md"
          >
            <InfoIcon aria-hidden="true" />
            <AlertDescription className="space-y-2 [&_p:not(:last-child)]:mb-0">
              <p className="text-pretty">
                {spatialText(
                  keyboardPlacement
                    ? placement.start
                      ? "keyboardEndInstruction"
                      : "keyboardStartInstruction"
                    : placement.start
                      ? "endInstruction"
                      : "startInstruction",
                )}
              </p>
              {invalidDrawing && (
                <p role="alert" className="text-destructive">
                  {spatialText("invalidDrawing")}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {keyboardPlacement && (
                  <Button
                    data-center-placement
                    className="min-h-11"
                    disabled={!loaded}
                    onClick={() => {
                      const center = map.current?.getCenter();
                      if (center) place([center.lng, center.lat]);
                    }}
                  >
                    {spatialText(placement.start ? "setEnd" : "setStart")}
                  </Button>
                )}
                <Button
                  className="min-h-11"
                  variant="outline"
                  onClick={() => {
                    map.current?.getCanvas().focus();
                    setPlacement(null);
                    setPreviewEnd(null);
                    setInvalidDrawing(false);
                  }}
                >
                  {spatialText("cancel")}
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        </>
      )}
      <div className="absolute top-2 left-2 z-(--z-sticky) max-h-[calc(100%-7rem)] max-w-[calc(100%-5rem)] space-y-2 overflow-y-auto rounded-lg border border-border/80 bg-popover/95 p-2 text-sm text-popover-foreground shadow-sm backdrop-blur-xs">
        <Select<Basemap>
          value={basemap}
          onValueChange={(value) => {
            if (!value) return;
            lifecycle.select(value);
          }}
        >
          <SelectTrigger
            className="w-full max-sm:min-h-11"
            aria-label={shared("basemap")}
          >
            <SelectValue>{shared(basemap)}</SelectValue>
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>
            <SelectItem value="street">{shared("street")}</SelectItem>
            <SelectItem value="outdoor">{shared("outdoor")}</SelectItem>
            <SelectItem value="dark">{shared("dark")}</SelectItem>
            <SelectItem value="topographic">{shared("topographic")}</SelectItem>
            {process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN && (
              <SelectItem value="satellite">{shared("satellite")}</SelectItem>
            )}
          </SelectContent>
        </Select>
        {controls}
        {(!loaded || switching) && basemapFailed === null && (
          <p role="status" className="text-xs text-muted-foreground">
            {shared("loading")}
          </p>
        )}
        {tracks.length > 0 &&
          tracks.every((track) => track.shown === false) && (
            <p role="status" className="max-w-72 text-sm text-muted-foreground">
              {t("allHidden")}
            </p>
          )}
      </div>
      <div
        role="group"
        aria-label={shared("controls")}
        className="absolute top-2 right-2 z-(--z-sticky) flex flex-col gap-1 rounded-lg border border-border/80 bg-popover/95 p-1 text-popover-foreground shadow-sm backdrop-blur-xs"
      >
        <Button
          size="icon"
          variant="outline"
          className="size-11"
          aria-label={shared("zoomIn")}
          onClick={() => {
            manualCamera.current = true;
            intentionalMovement.current = true;
            map.current?.zoomIn({ duration: 0 });
          }}
        >
          <PlusIcon aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="size-11"
          aria-label={shared("zoomOut")}
          onClick={() => {
            manualCamera.current = true;
            intentionalMovement.current = true;
            map.current?.zoomOut({ duration: 0 });
          }}
        >
          <MinusIcon aria-hidden="true" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="size-11"
          aria-label={t("fit")}
          onClick={() => {
            manualCamera.current = false;
            intentionalMovement.current = true;
            fit();
          }}
        >
          <CrosshairIcon aria-hidden="true" />
        </Button>
      </div>
      {basemapFailed !== null && (
        <MapErrorToast key={basemapFailed} message={t("basemapFailure")} />
      )}
      {(page.polar || drawingGeometry?.polar) && (
        <p className="absolute bottom-[max(2.5rem,var(--explorer-footer-clearance,0px))] left-2 z-(--z-sticky) max-w-[70%] rounded-md border border-border/80 bg-popover/95 px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm backdrop-blur-xs">
          {shared("polar")}
        </p>
      )}
      <details className="absolute bottom-6 right-2 z-(--z-sticky) max-w-[70%] rounded-lg border border-border/80 bg-popover/95 text-xs text-popover-foreground shadow-sm backdrop-blur-xs open:z-(--z-floating) lg:bottom-10 lg:p-2">
        <summary
          aria-label={shared("help")}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-md px-2.5 py-1.5 transition-colors duration-200 hover:bg-muted/60 lg:min-h-8 lg:px-1"
        >
          <span className="lg:hidden">{shared("helpCompact")}</span>
          <span className="hidden lg:inline">{shared("help")}</span>
        </summary>
        <div className="space-y-2 px-2.5 pb-2.5 text-pretty lg:p-0">
          <p>{shared("privacy")}</p>
          <p>{shared("interaction")}</p>
        </div>
      </details>
      <Dialog
        open={choices.length > 1}
        onOpenChange={(open) => {
          if (!open) setChooser(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("choose")}</DialogTitle>
          </DialogHeader>
          {choices.map((track) => (
            <Button
              key={track.id}
              variant="outline"
              className="min-h-11 h-auto justify-start whitespace-normal text-left"
              onClick={() => {
                setChooser(null);
                onSelect(track.id);
              }}
            >
              <span
                aria-hidden="true"
                className="h-6 w-1.5 shrink-0"
                style={{ backgroundColor: track.color }}
              />
              {track.name}
            </Button>
          ))}
        </DialogContent>
      </Dialog>
    </div>
  );
}
