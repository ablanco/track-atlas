"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import { ListActions } from "./list-actions";
import { ListSessionPrompt } from "./list-session-prompt";
import { useSearchParams } from "next/navigation";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { BookmarkPicker } from "./bookmark-picker";
import type { AuthLabels } from "./auth-control";
import { ActivityIcon } from "@/components/activity-icon";
import { ExploreEntryHint } from "@/components/explore-entry-hint";
import { ExploreSpatialControls } from "./explore-spatial-controls";
import { ExploreMap } from "@/components/explore-map";
import { getExploreTrackColor } from "@/tracks/explore-map";
import {
  parseExploreFilters,
  serializeExploreFilters,
  withExploreSpatialFilters,
} from "@/tracks/explore-query";
import { ExploreFilterDrawer } from "@/components/explore-filter-drawer";
import { ExploreFilters } from "@/components/explore-filters";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
} from "@/components/ui/pagination";
import { Input } from "@/components/ui/input";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { MapTrifoldIcon } from "@phosphor-icons/react/dist/csr/MapTrifold";
import { ListBulletsIcon } from "@phosphor-icons/react/dist/csr/ListBullets";
import { UserListIcon } from "@phosphor-icons/react/dist/csr/UserList";
import { EyeIcon } from "@phosphor-icons/react/dist/csr/Eye";
import { EyeClosedIcon } from "@phosphor-icons/react/dist/csr/EyeClosed";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import type {
  ExploreResult,
  ExploreViewport,
  ExploreDrawing,
  ExploreFilters as ExploreCriteria,
  ExploreGeometryStatus,
} from "@/tracks/explore-types";

// Hydration is the only readiness boundary; metadata loading never locks controls.
const subscribeToHydration = () => () => {};

function formatExploreDistance(meters: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "kilometer",
    // Keep short, nonzero tracks visible below the usual 0.01 km rounding.
    ...(meters > 0 && meters < 10
      ? { maximumSignificantDigits: 2 }
      : { maximumFractionDigits: 2 }),
  }).format(meters / 1000);
}

export function TrackExplorer({
  ownerId,
  listId,
  authLabels,
}: {
  ownerId?: string;
  listId?: string;
  authLabels?: AuthLabels;
}) {
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
  const t = useTranslations("Explore");
  const lists = useTranslations("Lists");
  const router = useRouter();
  const pathname = usePathname();
  const [listFailure, setListFailure] = useState<
    "unauthorized" | "notFound" | null
  >(null);
  const tracks = useTranslations("Tracks");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const uploadRequestId = ownerId ? searchParams.get("created") : null;
  const [draft, setDraft] = useState({
    query,
    text: searchParams.get("q") ?? "",
  });
  const text =
    draft.query === query ? draft.text : (searchParams.get("q") ?? "");
  const [snapshot, setSnapshot] = useState<{
    query: string;
    result: ExploreResult;
    slots: Record<string, number>;
    hidden: Set<string>;
  } | null>(null);
  const [lastQuery, setLastQuery] = useState(query);
  const result = snapshot?.query === query ? snapshot.result : null;
  const { filters, validQuery } = useMemo(() => {
    try {
      const params = new URLSearchParams(query);
      if (ownerId) params.delete("created");
      return {
        filters: parseExploreFilters(params),
        validQuery: true,
      };
    } catch {
      return {
        filters: parseExploreFilters(new URLSearchParams()),
        validQuery: false,
      };
    }
  }, [query, ownerId]);
  const [failedQuery, setFailedQuery] = useState<string | null>(null);
  const error = failedQuery === query;
  const list = useRef<HTMLDivElement>(null);
  const [selection, setSelection] = useState<{
    result: ExploreResult;
    id: string;
  } | null>(null);
  const viewportTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [restoreKey, setRestoreKey] = useState(0);
  const [placementMode, setPlacementMode] = useState<
    ExploreDrawing["mode"] | null
  >(null);
  const [drawRequest, setDrawRequest] = useState<{
    id: number;
    mode: ExploreDrawing["mode"];
  } | null>(null);
  const [currentViewport, setCurrentViewport] =
    useState<ExploreViewport | null>(null);
  const [view, setView] = useState<"list" | "map">("list");
  const selectedId =
    result && selection?.result === result ? selection.id : null;
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<
    Record<string, ExploreGeometryStatus>
  >({});
  const [retry, setRetry] = useState<{ id: string; attempt: number } | null>(
    null,
  );
  const entries = useRef(new Map<string, HTMLLIElement>());
  const mapTracks = useMemo(
    () =>
      result
        ? result.tracks.map((track) => ({
            id: track.id,
            name: track.name,
            color: getExploreTrackColor(snapshot!.slots[track.id]),
            shown: !snapshot!.hidden.has(track.id),
          }))
        : [],
    [result, snapshot],
  );
  const onStatus = useCallback((id: string, status: ExploreGeometryStatus) => {
    setStatuses((previous) =>
      previous[id] === status ? previous : { ...previous, [id]: status },
    );
  }, []);
  const selectFromMap = useCallback(
    (id: string) => {
      if (!result?.tracks.some((track) => track.id === id)) return;
      setSelection({ result, id });
      setView("list");
      requestAnimationFrame(() => {
        const entry = entries.current.get(id);
        entry
          ?.querySelector<HTMLButtonElement>("button")
          ?.focus({ preventScroll: true });
        entry?.scrollIntoView({ block: "nearest" });
      });
    },
    [result],
  );
  const [invalid, setInvalid] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSearch = useRef<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  if (lastQuery !== query) {
    setLastQuery(query);
    setFailedQuery(null);
    setInvalid(false);
    // Retain only palette slots and bounds while a new URL is reauthorized.
    // Mark even a Back-navigation snapshot unusable before committing a render.
    setSnapshot((previous) => (previous ? { ...previous, query: "\0" } : null));
  }
  const update = useCallback(
    (change: (params: URLSearchParams) => void, replace = false) => {
      // Read the URL synchronously so consecutive controls compose before a render.
      const params = new URLSearchParams(window.location.search);
      const created = ownerId ? params.get("created") : null;
      if (ownerId) params.delete("created");
      let searchChanged = false;
      if (pendingSearch.current !== null) {
        const value = pendingSearch.current.trim().replace(/\s+/gu, " ");
        searchChanged =
          value !== (params.get("q") ?? "").trim().replace(/\s+/gu, " ");
        if (value) params.set("q", value);
        else params.delete("q");
      }
      let canonical: URLSearchParams;
      try {
        change(params);
        // A page control still represents old results while new text is pending.
        if (searchChanged) params.delete("page");
        canonical = serializeExploreFilters(parseExploreFilters(params));
        if (created !== null) canonical.set("created", created);
      } catch {
        setInvalid(true);
        return;
      }
      setInvalid(false);
      setDraft({ query: canonical.toString(), text: canonical.get("q") ?? "" });
      pendingSearch.current = null;
      if (timer.current) clearTimeout(timer.current);
      window.history[replace ? "replaceState" : "pushState"](
        null,
        "",
        `${window.location.pathname}${canonical.size ? `?${canonical}` : ""}`,
      );
    },
    [ownerId],
  );
  const changeSpatial = useCallback(
    (
      spatial: Pick<ExploreCriteria, "viewport" | "drawing">,
      replace = false,
    ) => {
      update((params) => {
        const canonical = serializeExploreFilters(
          withExploreSpatialFilters(parseExploreFilters(params), spatial),
        );
        for (const key of [...params.keys()]) params.delete(key);
        canonical.forEach((value, key) => params.append(key, value));
      }, replace);
    },
    [update],
  );
  const onViewport = useCallback(
    (viewport: ExploreViewport, intentional: boolean) => {
      setCurrentViewport(viewport);
      if (!intentional) return;
      if (viewportTimer.current) clearTimeout(viewportTimer.current);
      viewportTimer.current = setTimeout(() => {
        const params = new URLSearchParams(window.location.search);
        if (!params.has("viewport")) return;
        const value = [
          viewport.west,
          viewport.south,
          viewport.east,
          viewport.north,
        ].join(",");
        if (params.get("viewport") !== value) changeSpatial({ viewport }, true);
      }, 300);
    },
    [changeSpatial],
  );
  useEffect(() => {
    const restore = () => {
      if (viewportTimer.current) clearTimeout(viewportTimer.current);
      setDrawRequest(null);
      setPlacementMode(null);
      setRestoreKey((value) => value + 1);
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  const viewportEnabled = !!filters.viewport;
  useEffect(() => {
    if (!viewportEnabled && viewportTimer.current)
      clearTimeout(viewportTimer.current);
  }, [viewportEnabled]);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    pendingSearch.current = null;
  }, [query]);
  useLayoutEffect(
    () => () => {
      // Next Activity retains hidden routes: discard metadata before returning.
      setSnapshot(null);
      setListFailure(null);
      setFailedQuery(null);
      setSelection(null);
      setHoveredId(null);
      setFocusedId(null);
      setStatuses({});
      setRetry(null);
      setDrawRequest(null);
      setPlacementMode(null);
      setCurrentViewport(null);
      if (viewportTimer.current) clearTimeout(viewportTimer.current);
    },
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    list.current?.scrollTo(0, 0);
    const params = new URLSearchParams(query);
    // Validate shared URLs before feeding their numeric values to sliders.
    try {
      const filters = new URLSearchParams(params);
      if (ownerId) filters.delete("created");
      parseExploreFilters(filters);
    } catch {
      queueMicrotask(() => {
        if (active) setFailedQuery(query);
      });
      return () => {
        active = false;
      };
    }
    const timeout = setTimeout(() => controller.abort(), 20_000);
    if (ownerId) params.set("ownerId", ownerId);
    if (listId) params.set("listId", listId);
    fetch(`/api/tracks/explore?${params}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          if (
            listId &&
            active &&
            (response.status === 401 || response.status === 404)
          ) {
            setSnapshot(null);
            setListFailure(
              response.status === 401 ? "unauthorized" : "notFound",
            );
          }
          throw Error("unavailable");
        }
        const data: ExploreResult = await response.json();
        if (active) {
          setListFailure(null);
          setSnapshot((previous) => {
            const retained = Object.fromEntries(
              data.tracks
                .filter((track) => previous?.slots[track.id] !== undefined)
                .map((track) => [track.id, previous!.slots[track.id]]),
            );
            const used = new Set(Object.values(retained));
            for (const track of data.tracks) {
              if (retained[track.id] !== undefined) continue;
              const slot = Array.from({ length: 10 }, (_, index) => index).find(
                (index) => !used.has(index),
              )!;
              retained[track.id] = slot;
              used.add(slot);
            }
            return {
              query,
              result: data,
              slots: retained,
              hidden: new Set(
                data.tracks
                  .filter((track) => previous?.hidden.has(track.id))
                  .map((track) => track.id),
              ),
            };
          });
          setStatuses({});
          setSelection(null);
          setHoveredId(null);
          setFocusedId(null);
          setFailedQuery(null);
          if (
            data.page !== Number(new URLSearchParams(query).get("page") ?? 1)
          ) {
            const canonical = new URLSearchParams(query);
            if (data.page === 1) canonical.delete("page");
            else canonical.set("page", String(data.page));
            window.history.replaceState(
              null,
              "",
              `${window.location.pathname}${canonical.size ? `?${canonical}` : ""}`,
            );
          }
        }
      })
      .catch(() => {
        if (active) setFailedQuery(query);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query, ownerId, listId, attempt]);
  useEffect(() => {
    const discard = () => {
      setSnapshot(null);
      setListFailure(null);
      setFailedQuery(null);
    };
    const restore = () => {
      discard();
      setAttempt((value) => value + 1);
    };
    const show = (event: PageTransitionEvent) => {
      if (event.persisted) restore();
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") discard();
      else restore();
    };
    window.addEventListener("pagehide", discard);
    window.addEventListener("pageshow", show);
    window.addEventListener("focus", restore);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pagehide", discard);
      window.removeEventListener("pageshow", show);
      window.removeEventListener("focus", restore);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  const onListUnauthorized = useCallback(() => {
    setSnapshot(null);
    setListFailure("unauthorized");
  }, []);
  const filterProps = {
    query,
    bounds: snapshot?.result.bounds ?? {
      maxDistanceKm: 1,
      maxElevationRangeMeters: 1,
    },
    isOwner: !!listId || (snapshot?.result.collection?.isOwner ?? false),
    disabled: !hydrated,
    onChange: update,
  };
  const toolbarScrollRef = useRef<HTMLDivElement>(null);
  const [toolbarOverflow, setToolbarOverflow] = useState({
    left: false,
    right: false,
  });
  const updateToolbarOverflow = useCallback(() => {
    const element = toolbarScrollRef.current;
    if (!element) return;
    const left = element.scrollLeft > 1;
    const right =
      element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
    setToolbarOverflow((previous) =>
      previous.left === left && previous.right === right
        ? previous
        : { left, right },
    );
  }, []);
  useEffect(() => {
    const element = toolbarScrollRef.current;
    if (!element) return;
    const frame = requestAnimationFrame(updateToolbarOverflow);
    element.addEventListener("scroll", updateToolbarOverflow, {
      passive: true,
    });
    const observer = new ResizeObserver(updateToolbarOverflow);
    observer.observe(element);
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) updateToolbarOverflow();
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      element.removeEventListener("scroll", updateToolbarOverflow);
      observer.disconnect();
    };
  }, [listFailure, updateToolbarOverflow]);
  useEffect(() => {
    const frame = requestAnimationFrame(updateToolbarOverflow);
    return () => cancelAnimationFrame(frame);
  }, [
    filterProps.isOwner,
    validQuery,
    uploadRequestId,
    query,
    hydrated,
    updateToolbarOverflow,
  ]);
  const hasFilters = [...searchParams.keys()].some(
    (key) => key !== "q" && key !== "page" && key !== "created",
  );
  if (listFailure)
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-5 pt-12 pb-[max(3rem,var(--explorer-footer-clearance))]"
      >
        {listFailure === "unauthorized" && authLabels ? (
          <ListSessionPrompt labels={authLabels} />
        ) : (
          <>
            <Alert variant="destructive">
              <WarningCircleIcon aria-hidden="true" />
              <AlertDescription>{lists("errors.notFound")}</AlertDescription>
            </Alert>
            <Link
              href="/lists"
              prefetch={false}
              className={buttonVariants({
                variant: "outline",
                className: "min-h-11",
              })}
            >
              <ArrowLeftIcon aria-hidden="true" />
              {lists("title")}
            </Link>
          </>
        )}
      </main>
    );
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col"
    >
      <h1 className="sr-only">
        {result?.list
          ? result.list.name
          : result?.collection
            ? t("collectionOwner", { name: result.collection.name })
            : t(ownerId ? "collection" : "title")}
      </h1>
      <div className="shrink-0 border-b px-3 py-1">
        {(invalid || !validQuery) && (
          <Alert variant="destructive" className="my-1">
            <WarningCircleIcon aria-hidden="true" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span>{t("invalidFilters")}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="max-sm:min-h-11"
                onClick={() =>
                  update((params) => {
                    for (const key of [...params.keys()]) params.delete(key);
                  })
                }
              >
                {t("clear")}
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <search aria-label={t("filters")}>
          <div
            className="relative"
            data-overflow-left={toolbarOverflow.left ? "true" : "false"}
            data-overflow-right={toolbarOverflow.right ? "true" : "false"}
          >
            <div
              ref={toolbarScrollRef}
              className="flex items-center gap-3 overflow-x-auto py-1"
            >
              <div className="relative min-w-0 flex-1 lg:w-56 lg:flex-none">
                <MagnifyingGlassIcon
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  type="search"
                  className="pl-9 max-sm:h-11"
                  disabled={!hydrated}
                  aria-label={t("search")}
                  placeholder={t("search")}
                  value={text}
                  onChange={(event) => {
                    const value = event.target.value;
                    setDraft({ query, text: value });
                    pendingSearch.current = value;
                    if (timer.current) clearTimeout(timer.current);
                    timer.current = setTimeout(() => {
                      update((params) => params.delete("page"));
                    }, 300);
                  }}
                />
              </div>
              {validQuery && (
                <>
                  <div className="hidden lg:contents">
                    <ExploreFilters {...filterProps} />
                  </div>
                  <ExploreFilterDrawer disabled={!hydrated} active={hasFilters}>
                    <ExploreFilters {...filterProps} layout="drawer" />
                  </ExploreFilterDrawer>
                </>
              )}
              {uploadRequestId && (
                <Link
                  href={`/users/${ownerId}/tracks`}
                  className="inline-flex min-h-11 shrink-0 items-center text-sm underline underline-offset-4"
                >
                  {t("allTracks")}
                </Link>
              )}
            </div>
            {toolbarOverflow.left && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-linear-to-r from-background to-transparent"
              />
            )}
            {toolbarOverflow.right && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-linear-to-l from-background to-transparent"
              />
            )}
          </div>
        </search>
      </div>
      <div className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 z-(--z-floating) -translate-x-1/2 lg:hidden">
        <Button
          type="button"
          className="h-11 gap-2 rounded-full px-5 shadow-lg"
          onClick={() =>
            setView((current) => (current === "list" ? "map" : "list"))
          }
        >
          {view === "list" ? (
            <MapTrifoldIcon aria-hidden="true" className="size-5" />
          ) : (
            <ListBulletsIcon aria-hidden="true" className="size-5" />
          )}
          {t(view === "list" ? "map" : "list")}
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <section
          className={`min-h-0 w-full flex-col lg:flex lg:w-96 lg:shrink-0 lg:border-r ${view === "list" ? "flex" : "hidden"}`}
          aria-label={t("results")}
        >
          {result?.list && (
            <div className="space-y-3 border-b p-4">
              <Link
                href="/lists"
                prefetch={false}
                className="flex w-fit items-center gap-2 pb-1 text-sm text-muted-foreground underline underline-offset-4 transition-colors duration-200 hover:text-foreground max-sm:min-h-11"
              >
                <ArrowLeftIcon aria-hidden="true" className="size-4" />
                {lists("title")}
              </Link>
              <h2 className="text-lg font-semibold tracking-tight text-balance break-words">
                {result.list.name}
              </h2>
              <div className="flex flex-wrap gap-2">
                <ListActions
                  list={result.list}
                  onRenamed={() => {
                    setSnapshot(null);
                    setAttempt((value) => value + 1);
                  }}
                  onDeleted={() => router.push("/lists")}
                  onUnauthorized={() => {
                    setSnapshot(null);
                    setListFailure("unauthorized");
                  }}
                />
              </div>
            </div>
          )}
          {result?.collection && (
            <div className="space-y-2 border-b p-4 text-sm">
              <Link
                href="/tracks"
                className="flex w-fit items-center gap-2 text-sm text-muted-foreground underline-offset-4 transition-colors duration-200 hover:text-foreground hover:underline max-sm:min-h-11"
              >
                <ArrowLeftIcon aria-hidden="true" className="size-4" />
                {t("title")}
              </Link>
              <div className="flex items-center gap-2">
                <Avatar aria-hidden="true">
                  {result.collection.avatarUrl && (
                    <AvatarImage
                      src={result.collection.avatarUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <AvatarFallback>
                    {Array.from(result.collection.name)[0]}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 font-medium break-words">
                  {result.collection.name}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground tabular-nums">
                  <UserListIcon
                    aria-hidden="true"
                    weight="regular"
                    className="size-4"
                  />
                  {t("followers", { count: result.collection.followerCount })}
                </span>
              </div>
            </div>
          )}
          {error ? (
            <div className="p-4">
              <Alert variant="destructive">
                <WarningCircleIcon aria-hidden="true" />
                <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                  <span>{t("unavailable")}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="max-sm:min-h-11"
                    onClick={() => {
                      setFailedQuery(null);
                      setSnapshot(null);
                      setAttempt((x) => x + 1);
                    }}
                  >
                    {t("retry")}
                  </Button>
                </AlertDescription>
              </Alert>
            </div>
          ) : !result ? (
            <div role="status" className="min-h-0 flex-1 overflow-hidden">
              <span className="sr-only">{t("loading")}</span>
              <div className="border-b px-4 py-3.5">
                <Skeleton className="h-4 w-32" />
              </div>
              <div className="divide-y">
                {Array.from({ length: 5 }, (_, index) => (
                  <div
                    key={index}
                    className="relative flex items-start gap-2 px-3 py-2.5 pl-5"
                  >
                    <Skeleton className="absolute inset-y-0 left-0 w-1.5 rounded-none" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3.5 w-1/2" />
                    </div>
                    <Skeleton className="size-8 shrink-0 rounded-md" />
                    <Skeleton className="size-8 shrink-0 rounded-md" />
                    <Skeleton className="size-8 shrink-0 rounded-lg" />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div
              ref={list}
              className="min-h-0 flex-1 overflow-y-auto pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-20"
            >
              <p
                role="status"
                className="px-4 py-3 text-sm text-muted-foreground tabular-nums"
              >
                {t("count", { count: result.total })}
              </p>
              {result.tracks.length === 0 && (
                <div className="mx-4 mb-4 space-y-3 rounded-xl border border-dashed bg-card/50 p-6 text-center">
                  {result.scopeCount > 0 ? (
                    <MagnifyingGlassIcon
                      aria-hidden="true"
                      className="mx-auto size-8 text-muted-foreground"
                    />
                  ) : (
                    <MapTrifoldIcon
                      aria-hidden="true"
                      className="mx-auto size-8 text-muted-foreground"
                    />
                  )}
                  <p className="text-sm text-pretty text-muted-foreground">
                    {listId && result.scopeCount === 0
                      ? lists("emptyList")
                      : t(
                          result.scopeCount === 0
                            ? ownerId
                              ? "emptyCollection"
                              : "emptyPublic"
                            : "noMatches",
                        )}
                  </p>
                  {(result.scopeCount > 0 ||
                    (listId && result.scopeCount === 0)) && (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {result.scopeCount > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          className="max-sm:min-h-11"
                          onClick={() =>
                            update((params) => {
                              for (const key of [...params.keys()])
                                params.delete(key);
                            })
                          }
                        >
                          {t("clear")}
                        </Button>
                      )}
                      {listId && result.scopeCount === 0 && (
                        <Link
                          href="/tracks"
                          className={buttonVariants({
                            variant: "outline",
                            className: "max-sm:min-h-11",
                          })}
                        >
                          {t("title")}
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              )}
              {result.tracks.length > 0 && (
                <ul aria-label={t("results")}>
                  {result.tracks.map((track) => (
                    <li
                      key={track.id}
                      ref={(node) => {
                        if (node) entries.current.set(track.id, node);
                        else entries.current.delete(track.id);
                      }}
                      onMouseEnter={() => setHoveredId(track.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onFocusCapture={() => setFocusedId(track.id)}
                      onBlurCapture={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget))
                          setFocusedId(null);
                      }}
                      className={`relative cursor-pointer border-b px-3 py-2.5 pl-5 transition-colors duration-200 ${selectedId === track.id ? "bg-accent ring-2 ring-inset ring-ring" : "hover:bg-accent/50"}`}
                      onClick={(event) => {
                        if (!(event.target as HTMLElement).closest("a, button"))
                          setSelection({ result, id: track.id });
                      }}
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          className="absolute inset-y-0 left-0 w-1.5 origin-left transition-transform duration-200 focus-visible:scale-x-200 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                          style={{
                            backgroundColor: getExploreTrackColor(
                              snapshot!.slots[track.id],
                            ),
                          }}
                          aria-label={t("selectTrack", { name: track.name })}
                          aria-pressed={selectedId === track.id}
                          onClick={() => setSelection({ result, id: track.id })}
                        />
                        <div className="min-w-0 flex-1">
                          <Link
                            className="block break-words text-sm leading-5 font-semibold hover:underline"
                            href={`/tracks/${track.id}`}
                            prefetch={false}
                          >
                            {track.name}
                          </Link>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground tabular-nums">
                            <ExploreEntryHint
                              label={tracks(`activities.${track.activity}`)}
                            >
                              <ActivityIcon activity={track.activity} />
                            </ExploreEntryHint>
                            <span>
                              {t("difficultyValue", {
                                value: track.difficulty,
                              })}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {formatExploreDistance(
                                track.distanceMeters,
                                locale,
                              )}
                            </span>
                          </div>
                          {statuses[track.id] !== "ready" && (
                            <div
                              className="text-xs text-muted-foreground"
                              role="status"
                            >
                              {(statuses[track.id] ?? "loading") ===
                                "loading" && t("pathLoading")}
                              {statuses[track.id] === "error" && (
                                <>
                                  <span>{t("pathError")}</span>
                                  <Button
                                    type="button"
                                    variant="link"
                                    size="sm"
                                    className="max-sm:min-h-11"
                                    aria-label={t("retryPath", {
                                      name: track.name,
                                    })}
                                    onClick={() =>
                                      setRetry((previous) => ({
                                        id: track.id,
                                        attempt: (previous?.attempt ?? 0) + 1,
                                      }))
                                    }
                                  >
                                    {t("retry")}
                                  </Button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="max-sm:min-h-11 max-sm:min-w-11"
                          aria-label={t(
                            snapshot!.hidden.has(track.id)
                              ? "showOnMap"
                              : "hideOnMap",
                            { name: track.name },
                          )}
                          title={t(
                            snapshot!.hidden.has(track.id)
                              ? "showOnMap"
                              : "hideOnMap",
                            { name: track.name },
                          )}
                          aria-pressed={!snapshot!.hidden.has(track.id)}
                          onClick={() => {
                            setSelection(null);
                            setHoveredId(null);
                            setFocusedId(null);
                            setSnapshot((current) => {
                              if (!current || current.result !== result)
                                return current;
                              const hidden = new Set(current.hidden);
                              if (hidden.has(track.id)) hidden.delete(track.id);
                              else hidden.add(track.id);
                              return { ...current, hidden };
                            });
                          }}
                        >
                          {snapshot!.hidden.has(track.id) ? (
                            <EyeClosedIcon
                              aria-hidden="true"
                              weight="regular"
                            />
                          ) : (
                            <EyeIcon aria-hidden="true" weight="regular" />
                          )}
                        </Button>
                        <BookmarkPicker
                          key={`${track.id}:${attempt}`}
                          trackId={track.id}
                          authLabels={authLabels}
                          initialBookmarked={track.isBookmarked ?? false}
                          onUnauthorized={
                            listId ? onListUnauthorized : undefined
                          }
                          onMembershipChange={(changedListId, contains) => {
                            if (changedListId === listId && !contains) {
                              setSnapshot(null);
                              setAttempt((value) => value + 1);
                            }
                          }}
                        />
                        <div className="flex shrink-0 flex-col items-center gap-0.5">
                          <ExploreEntryHint
                            label={track.owner.name}
                            href={`/users/${track.owner.id}/tracks`}
                          >
                            <Avatar size="sm" aria-hidden="true">
                              {track.owner.avatarUrl && (
                                <AvatarImage
                                  src={track.owner.avatarUrl}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                />
                              )}
                              <AvatarFallback>
                                {Array.from(track.owner.name)[0]}
                              </AvatarFallback>
                            </Avatar>
                          </ExploreEntryHint>
                          {track.visibility === "private" && (
                            <span className="rounded bg-muted px-1.5 text-xs leading-4 text-muted-foreground">
                              {t("private")}
                            </span>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {result.pageCount > 1 && (
                <Pagination
                  aria-label={t("pagination")}
                  className="justify-start border-t p-4"
                >
                  <PaginationContent className="flex-wrap">
                    {Array.from(
                      { length: Math.min(result.pageCount, 7) },
                      (_, i) => {
                        const page =
                          result.pageCount <= 7
                            ? i + 1
                            : Math.min(
                                Math.max(1, result.page - 3),
                                result.pageCount - 6,
                              ) + i;
                        const params = new URLSearchParams(query);
                        if (page === 1) params.delete("page");
                        else params.set("page", String(page));
                        return (
                          <PaginationItem key={page}>
                            <PaginationLink
                              href={`${pathname}${params.size ? `?${params}` : ""}`}
                              prefetch={false}
                              className="max-sm:size-11"
                              aria-label={t("page", { page })}
                              isActive={page === result.page}
                              onClick={(event) => {
                                if (
                                  event.button !== 0 ||
                                  event.metaKey ||
                                  event.ctrlKey ||
                                  event.shiftKey ||
                                  event.altKey
                                )
                                  return;
                                event.preventDefault();
                                update((params) => {
                                  if (page === 1) params.delete("page");
                                  else params.set("page", String(page));
                                });
                              }}
                            >
                              {page}
                            </PaginationLink>
                          </PaginationItem>
                        );
                      },
                    )}
                  </PaginationContent>
                </Pagination>
              )}
            </div>
          )}
        </section>
        <section
          aria-label={t("map")}
          className={`relative min-h-0 min-w-0 flex-1 lg:block ${view === "map" ? "block" : "hidden"}`}
        >
          <ExploreMap
            controls={
              validQuery && (
                <ExploreSpatialControls
                  viewport={filters.viewport ?? null}
                  drawing={filters.drawing ?? null}
                  placementMode={placementMode}
                  currentViewport={currentViewport}
                  disabled={!hydrated}
                  onDraw={(mode) => {
                    setView("map");
                    setPlacementMode(mode);
                    setDrawRequest({ id: Date.now(), mode });
                  }}
                  onChange={changeSpatial}
                />
              )
            }
            tracks={mapTracks}
            selectedId={selectedId}
            highlightedId={hoveredId ?? focusedId}
            onSelect={selectFromMap}
            onStatus={onStatus}
            retry={retry}
            spatial={{
              viewport: filters.viewport,
              drawing: filters.drawing,
              restoreKey,
            }}
            drawRequest={drawRequest}
            onPlacementMode={setPlacementMode}
            onDrawing={(drawing) => changeSpatial({ drawing })}
            onViewport={onViewport}
          />
        </section>
      </div>
    </main>
  );
}
