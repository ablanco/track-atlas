"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { BookmarkSimpleIcon } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/csr/WarningCircle";
import type { TrackListPicker, TrackListErrorCode } from "@/tracks/list-types";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { Skeleton } from "./ui/skeleton";
import { LoginModal, type AuthLabels } from "./auth-control";
import { ListNameForm } from "./list-name-form";
import { listRequest, listError } from "./list-request";

export function BookmarkPicker({
  trackId,
  authLabels,
  initialBookmarked = false,
  loadInitial = false,
  onMembershipChange,
  onUnauthorized,
  size = "default",
}: {
  trackId: string;
  authLabels?: AuthLabels;
  initialBookmarked?: boolean;
  loadInitial?: boolean;
  onMembershipChange?(listId: string, contains: boolean): void;
  onUnauthorized?(): void;
  size?: "default" | "lg" | "toolbox";
}) {
  const t = useTranslations("Lists");
  const locale = useLocale();
  const [login, setLogin] = useState(false);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<TrackListPicker | null>(null);
  const [filled, setFilled] = useState(initialBookmarked);
  const [error, setError] = useState<TrackListErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const generation = useRef(0);
  const operations = useRef(0);
  const [operation, setOperation] = useState(0);
  const mutation = useRef<AbortController | null>(null);
  function cancelOperations() {
    setOperation(++operations.current);
    mutation.current?.abort();
    setBusy(false);
  }
  useLayoutEffect(() => {
    const lifetime = generation;
    return () => {
      lifetime.current++;
      cancelOperations();
      setData(null);
      setFilled(false);
      setOpen(false);
      setLogin(false);
      setError(null);
    };
  }, []);
  useEffect(() => {
    // Strict Mode and Activity cleanup discard private state. Reauthorize even
    // a closed explorer picker on resumption; never replay discarded props.
    if (
      (!open && !loadInitial && generation.current === 0 && attempt === 0) ||
      document.visibilityState === "hidden"
    )
      return;
    const controller = new AbortController();
    const lifetime = generation;
    const current = ++lifetime.current;
    listRequest<TrackListPicker>(`/api/lists?trackId=${trackId}`, {
      signal: controller.signal,
    })
      .then((value) => {
        if (current === generation.current) {
          setData(open ? value : null);
          setFilled(value.lists.some((list) => list.containsTrack));
        }
      })
      .catch((cause) => {
        if (current === generation.current && !controller.signal.aborted) {
          const code = listError(cause);
          setError(code);
          if (code === "unauthorized") {
            setData(null);
            setFilled(false);
            setOpen(false);
            if (open) {
              setLogin(true);
              onUnauthorized?.();
            }
          }
        }
      });
    return () => {
      lifetime.current++;
      controller.abort();
    };
  }, [open, trackId, attempt, loadInitial, onUnauthorized]);
  useEffect(() => {
    const discard = () => {
      generation.current++;
      cancelOperations();
      setOpen(false);
      setLogin(false);
      setData(null);
      setFilled(false);
      setError(null);
      setAttempt((value) => value + 1);
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) discard();
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") discard();
      else setAttempt((value) => value + 1);
    };
    window.addEventListener("pageshow", restore);
    window.addEventListener("pagehide", discard);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("pagehide", discard);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  async function toggle(id: string, contains: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const current = generation.current;
    const controller = new AbortController();
    mutation.current = controller;
    try {
      await listRequest(`/api/lists/${id}/tracks/${trackId}`, {
        method: contains ? "PUT" : "DELETE",
        signal: controller.signal,
      });
      if (current !== generation.current) return;
      const next = {
        lists: data!.lists.map((list) =>
          list.id === id ? { ...list, containsTrack: contains } : list,
        ),
      };
      setData(next);
      setFilled(next.lists.some((list) => list.containsTrack));
      onMembershipChange?.(id, contains);
    } catch (cause) {
      if (current !== generation.current) return;
      const code = listError(cause);
      setError(code);
      if (code === "unauthorized") {
        setData(null);
        setFilled(false);
        setOpen(false);
        setLogin(true);
        onUnauthorized?.();
      }
    } finally {
      if (current === generation.current && !controller.signal.aborted)
        setBusy(false);
    }
  }
  return (
    <>
      <Popover
        open={open}
        onOpenChange={(value) => {
          if (!value) {
            generation.current++;
            cancelOperations();
          }
          setOpen(value);
          setData(null);
          setError(null);
        }}
      >
        <PopoverTrigger
          render={
            <Button
              ref={trigger}
              type="button"
              variant={size === "toolbox" ? "outline" : "ghost"}
              size={size === "toolbox" ? "default" : "icon"}
              className={
                size === "toolbox"
                  ? "min-h-11 w-full justify-start text-left"
                  : size === "lg"
                    ? "size-12 shrink-0"
                    : "shrink-0 max-sm:min-h-11 max-sm:min-w-11"
              }
              aria-label={t("bookmark")}
              aria-pressed={filled}
            />
          }
        >
          <BookmarkSimpleIcon
            aria-hidden="true"
            className={size === "lg" ? "size-8" : undefined}
            weight={filled ? "fill" : "regular"}
          />
          {size === "toolbox" && t("bookmark")}
        </PopoverTrigger>
        <PopoverContent
          sideOffset={6}
          onClick={(event) => event.stopPropagation()}
          aria-label={t("bookmark")}
          className="max-h-[min(32rem,var(--available-height))]"
        >
          {data ? (
            <PickerChoices
              data={data}
              busy={busy}
              toggle={toggle}
              onPendingChange={(pending) => {
                if (operation === operations.current) setBusy(pending);
              }}
              trackId={trackId}
              onCreated={(list) => {
                if (operation !== operations.current) return;
                setData((previous) => ({
                  lists: [
                    { ...list, containsTrack: true },
                    ...(previous?.lists ?? []),
                  ],
                }));
                setError(null);
                setFilled(true);
                onMembershipChange?.(list.id, true);
              }}
              onUnauthorized={() => {
                if (operation !== operations.current) return;
                setData(null);
                setFilled(false);
                setOpen(false);
                setLogin(true);
                onUnauthorized?.();
              }}
            />
          ) : (
            <div role="status" className="space-y-3">
              <span className="sr-only">{t("loading")}</span>
              <Skeleton className="h-9 w-full" />
              <div className="space-y-2 py-1">
                {Array.from({ length: 3 }, (_, index) => (
                  <div key={index} className="flex items-center gap-3 py-2">
                    <Skeleton className="size-4 shrink-0 rounded" />
                    <Skeleton className="h-4 w-3/4" />
                  </div>
                ))}
              </div>
              <div className="border-t pt-3 space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-9 w-full" />
              </div>
            </div>
          )}
          {error && (
            <Alert variant="destructive" className="mt-3">
              <WarningCircleIcon aria-hidden="true" />
              <AlertDescription className="space-y-2">
                <p>{t(`errors.${error}`)}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="max-sm:min-h-11"
                  onClick={() => {
                    setError(null);
                    setAttempt((x) => x + 1);
                  }}
                >
                  {t("retry")}
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </PopoverContent>
      </Popover>
      {login && authLabels && (
        <LoginModal
          locale={locale}
          labels={authLabels}
          onSubmit={() => {}}
          onClose={() => {
            setLogin(false);
            trigger.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
}
function PickerChoices({
  data,
  busy,
  toggle,
  trackId,
  onCreated,
  onUnauthorized,
  onPendingChange,
}: {
  data: TrackListPicker;
  busy: boolean;
  toggle(id: string, contains: boolean): void;
  trackId: string;
  onCreated(list: import("@/tracks/list-types").TrackListSummary): void;
  onUnauthorized(): void;
  onPendingChange(pending: boolean): void;
}) {
  const t = useTranslations("Lists");
  const [search, setSearch] = useState("");
  const choices = data.lists.filter((list) =>
    list.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  return (
    <div className="space-y-3">
      <Input
        type="search"
        aria-label={t("search")}
        placeholder={t("search")}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="max-sm:h-11"
      />
      <div className="max-h-56 overflow-y-auto">
        {choices.length === 0 && (
          <p className="py-3 text-sm text-pretty text-muted-foreground">
            {t(data.lists.length ? "noMatches" : "emptyPicker")}
          </p>
        )}
        {choices.map((list) => (
          <label
            key={list.id}
            className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 break-words text-sm transition-colors duration-200 hover:bg-accent/50"
          >
            <input
              type="checkbox"
              checked={list.containsTrack}
              disabled={busy}
              className="size-4 shrink-0 rounded border-input accent-primary"
              onChange={(e) => toggle(list.id, e.target.checked)}
            />
            {list.name}
          </label>
        ))}
      </div>
      <div className="border-t pt-3">
        <ListNameForm
          trackId={trackId}
          disabled={busy}
          onPendingChange={onPendingChange}
          onSaved={onCreated}
          onUnauthorized={onUnauthorized}
        />
      </div>
    </div>
  );
}
