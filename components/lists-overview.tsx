"use client";
import { Fragment, useEffect, useLayoutEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { BookmarkSimpleIcon } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { Link } from "@/i18n/navigation";
import type { TrackListIndex, TrackListErrorCode } from "@/tracks/list-types";
import type { AuthLabels } from "./auth-control";
import { listError, listRequest } from "./list-request";
import { ListNameForm } from "./list-name-form";
import { ListActions } from "./list-actions";
import { ListSessionPrompt } from "./list-session-prompt";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import {
  Pagination,
  PaginationButton,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "./ui/pagination";
import { Skeleton } from "./ui/skeleton";

export function ListsOverview({ labels }: { labels: AuthLabels }) {
  const t = useTranslations("Lists");
  const query = useSearchParams().toString();
  const [data, setData] = useState<{
    query: string;
    value: TrackListIndex;
  } | null>(null);
  const [error, setError] = useState<TrackListErrorCode | null>(null);
  const [attempt, setAttempt] = useState(0);
  const result = data?.query === query ? data.value : null;
  useLayoutEffect(
    () => () => {
      setData(null);
      setError(null);
    },
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    listRequest<TrackListIndex>(`/api/lists?${query}`, {
      signal: controller.signal,
    })
      .then((value) => {
        if (!active) return;
        setData({ query, value });
        setError(null);
        if (
          value.page !== Number(new URLSearchParams(query).get("page") ?? 1)
        ) {
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${value.page > 1 ? `?page=${value.page}` : ""}`,
          );
        }
      })
      .catch((cause) => {
        if (active) {
          setData(null);
          setError(listError(cause));
        }
      });
    const restore = () => {
      setData(null);
      setError(null);
      setAttempt((x) => x + 1);
    };
    window.addEventListener("pageshow", restore);
    window.addEventListener("focus", restore);
    return () => {
      active = false;
      controller.abort();
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("focus", restore);
    };
  }, [query, attempt]);
  const refresh = () => {
    setData(null);
    setAttempt((x) => x + 1);
  };
  const unauthorized = () => {
    setData(null);
    setError("unauthorized");
  };
  if (error === "unauthorized") return <ListSessionPrompt labels={labels} />;
  const pages = result
    ? [
        ...new Set([
          1,
          result.page - 1,
          result.page,
          result.page + 1,
          result.pageCount,
        ]),
      ]
        .filter((page) => page >= 1 && page <= result.pageCount)
        .sort((a, b) => a - b)
    : [];
  return (
    <div className="space-y-6">
      <ListNameForm
        inline
        onSaved={() => {
          if (query)
            window.history.pushState(null, "", window.location.pathname);
          refresh();
        }}
        onUnauthorized={unauthorized}
      />
      {error ? (
        <Alert variant="destructive">
          <WarningCircleIcon aria-hidden="true" />
          <AlertDescription className="space-y-2">
            <p>{t(`errors.${error}`)}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-sm:min-h-11"
              onClick={refresh}
            >
              {t("retry")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : !result ? (
        <div
          role="status"
          className="divide-y divide-border rounded-xl border border-border/60 bg-card shadow-xs"
        >
          <span className="sr-only">{t("loading")}</span>
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-5 w-44" />
                <Skeleton className="h-4 w-24" />
              </div>
              <div className="flex gap-2">
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-8 w-16" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {result.lists.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border/80 bg-muted/20 px-6 py-10 text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <BookmarkSimpleIcon
                  className="size-5"
                  weight="regular"
                  aria-hidden="true"
                />
              </span>
              <p className="max-w-sm text-sm text-pretty text-muted-foreground">
                {t("empty")}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border/60 bg-card shadow-xs">
              {result.lists.map((list) => (
                <li
                  key={list.id}
                  className="flex flex-wrap items-center gap-3 p-4 transition-colors duration-200 hover:bg-muted/40"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/lists/${list.id}`}
                      prefetch={false}
                      className="break-words font-semibold text-foreground underline underline-offset-4 transition-colors duration-200 hover:text-primary"
                    >
                      {list.name}
                    </Link>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {t("trackCount", { count: list.trackCount })}
                    </p>
                  </div>
                  <ListActions
                    list={list}
                    onRenamed={refresh}
                    onDeleted={refresh}
                    onUnauthorized={unauthorized}
                  />
                </li>
              ))}
            </ul>
          )}
          {result.pageCount > 1 && (
            <div className="flex flex-col items-center gap-2">
              <span className="text-sm text-muted-foreground tabular-nums">
                {t("pageOf", { page: result.page, count: result.pageCount })}
              </span>
              <Pagination aria-label={t("pagination")}>
                <PaginationContent className="flex-wrap justify-center">
                  {pages.map((page, index) => (
                    <Fragment key={page}>
                      {index > 0 && page > pages[index - 1] + 1 && (
                        <PaginationItem>
                          <PaginationEllipsis />
                        </PaginationItem>
                      )}
                      <PaginationItem>
                        <PaginationButton
                          isActive={page === result.page}
                          className="max-sm:size-11"
                          aria-label={t("page", { page })}
                          onClick={() =>
                            window.history.pushState(
                              null,
                              "",
                              `${window.location.pathname}${page > 1 ? `?page=${page}` : ""}`,
                            )
                          }
                        >
                          {page}
                        </PaginationButton>
                      </PaginationItem>
                    </Fragment>
                  ))}
                </PaginationContent>
              </Pagination>
            </div>
          )}
        </>
      )}
    </div>
  );
}
