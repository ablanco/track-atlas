"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { parseAdminFieldErrors } from "@/admin/edit-validation";
import type { AdminFieldErrors, AdminMutationRequest } from "@/admin/types";
import { Alert } from "@/components/ui/alert";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AdminConfirmDialog } from "./confirm-dialog";
import { AdminFilterToolbar } from "./filter-toolbar";
import { AdminModelTable } from "./model-table";
import { AdminOverview } from "./overview";
import { AdminRecordDetail } from "./record-detail";
import {
  buildAdminEndpoint,
  buildAdminListHref,
  formatAdminMessage,
  formatAdminModelName,
  omitAdminFieldError,
  parseAdminRoute,
  type AdminSnapshot,
} from "./shared";
import { AdminSidebar } from "./sidebar";

export function AdminPanel() {
  const pathname = usePathname();
  const query = useSearchParams();
  return (
    <TooltipProvider>
      <SidebarProvider className="relative min-h-0 items-start [&>[data-slot=sidebar]]:sticky [&>[data-slot=sidebar]]:top-4 [&>[data-slot=sidebar]]:h-[calc(100svh-2rem)]">
        <AdminSidebar />
        <SidebarInset
          id="main-content"
          tabIndex={-1}
          className="min-w-0 px-4 py-6 md:px-8"
        >
          <AdminPanelState key={pathname + "?" + query.toString()} />
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}

function AdminPanelState() {
  const t = useTranslations("Admin");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams();
  const { model, id, registry } = parseAdminRoute(pathname);
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState<AdminMutationRequest | null>(null);
  const [editFieldErrors, setEditFieldErrors] = useState<AdminFieldErrors>({});
  const [editErrorCount, setEditErrorCount] = useState(0);
  const [notice, setNotice] = useState("");
  const mutationRequest = useRef<AbortController | null>(null);
  const suppressDialogReturnFocus = useRef(false);
  const key = pathname + "?" + query.toString();
  const back = query.get("back") ?? "";

  function requestMutation(request: AdminMutationRequest) {
    suppressDialogReturnFocus.current = false;
    setConfirm(request);
  }

  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    const clear = () => {
      mutationRequest.current?.abort();
      setPending(false);
      setSnapshot(null);
      setSelected([]);
      setConfirm(null);
      setEditFieldErrors({});
    };
    clear();
    // Discard errors with the authorized snapshot whenever the request changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError("");

    async function load() {
      try {
        const response = await fetch(buildAdminEndpoint(model, id, query), {
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(30000),
          ]),
        });
        const body = await response.json();
        if (!response.ok) throw Error(body.error ?? "unavailable");
        if (!alive) return;
        setSnapshot(body);
      } catch (e) {
        if (alive && !controller.signal.aborted) {
          setSnapshot(null);
          setError(e instanceof Error ? e.message : "unavailable");
        }
      }
    }

    void load();

    const hidden = () => {
      if (document.hidden) {
        alive = false;
        controller.abort();
        clear();
      } else {
        setRevision((v) => v + 1);
        router.refresh();
      }
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        clear();
        setRevision((v) => v + 1);
        router.refresh();
      }
    };

    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pageshow", restore);
    return () => {
      alive = false;
      controller.abort();
      mutationRequest.current?.abort();
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pageshow", restore);
    };
  }, [key, revision, model, id, query, router]);

  async function mutate() {
    if (!confirm) return;
    const controller = new AbortController();
    mutationRequest.current = controller;
    suppressDialogReturnFocus.current = false;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/mutations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Admin-Locale": locale,
        },
        body: JSON.stringify(confirm),
        cache: "no-store",
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(30000),
        ]),
      });
      const body = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        if (response.status === 400 && confirm.operation === "update") {
          const parsedErrors = parseAdminFieldErrors(
            body.fieldErrors,
            confirm.model,
          );
          if (parsedErrors) {
            suppressDialogReturnFocus.current = true;
            setConfirm(null);
            setError("");
            setNotice("");
            setEditFieldErrors(parsedErrors);
            setEditErrorCount((v) => v + 1);
            return;
          }
        }
        throw Error(body.error ?? "unavailable");
      }
      setConfirm(null);
      setEditFieldErrors({});
      setSelected([]);
      if (confirm.operation === "delete") {
        toast.add({
          type: "success",
          title: t("deleted", { count: confirm.ids.length }),
        });
        if (id && model) {
          setSnapshot(null);
          router.replace(buildAdminListHref(model, back));
          return;
        }
        setNotice("");
      } else {
        setNotice(body.warning ? t("deliveryWarning") : t("saved"));
      }
      setRevision((v) => v + 1);
    } catch (e) {
      if (controller.signal.aborted) return;
      const code = e instanceof Error ? e.message : "unavailable";
      setError(code);
      if (["unauthorized", "forbidden"].includes(code)) {
        setSnapshot(null);
        setConfirm(null);
        setSelected([]);
        router.refresh();
      }
    } finally {
      if (mutationRequest.current === controller) setPending(false);
    }
  }

  return (
    <section className="min-w-0 space-y-6" aria-busy={!snapshot && !error}>
      <header>
        <div className="flex items-center gap-2">
          <SidebarTrigger className="min-h-11 min-w-11" />
          <p className="text-xs font-medium tracking-wide text-muted-foreground">
            {t("title")}
          </p>
        </div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance">
          {model ? formatAdminModelName(t, model) : t("overview")}
        </h1>
        <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground">
          {t("subtitle")}
        </p>
      </header>
      {error && !confirm && (
        <Alert role="alert" variant="destructive">
          {formatAdminMessage(t, error)}
        </Alert>
      )}
      {notice && (
        <Alert
          role="status"
          variant={notice === t("deliveryWarning") ? "default" : "success"}
        >
          {notice}
        </Alert>
      )}
      {!snapshot && !error && (
        <div role="status" className="space-y-6">
          <span className="sr-only">{t("loading")}</span>
          {!model ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-28 rounded-xl" />
                ))}
              </div>
              <div className="grid gap-6 xl:grid-cols-2">
                <Skeleton className="h-96 rounded-xl" />
                <Skeleton className="h-96 rounded-xl" />
              </div>
            </>
          ) : id ? (
            <div className="space-y-4">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-72 rounded-xl" />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <Skeleton className="h-11 w-48" />
                <Skeleton className="h-11 w-36" />
                <Skeleton className="h-11 w-24" />
              </div>
              <Skeleton className="h-80 rounded-xl" />
            </div>
          )}
        </div>
      )}
      {(snapshot?.cards || snapshot?.history) && (
        <AdminOverview
          cards={snapshot.cards}
          storage={snapshot.storage}
          history={snapshot.history}
        />
      )}
      {registry && !id && model && (
        <AdminFilterToolbar
          key={key}
          model={model}
          registry={registry}
          pathname={pathname}
          query={query}
        />
      )}
      {snapshot?.rows && registry && model && (
        <AdminModelTable
          model={model}
          registry={registry}
          rows={snapshot.rows}
          page={snapshot.page ?? 1}
          total={snapshot.total ?? 0}
          pageSize={snapshot.pageSize ?? 25}
          pathname={pathname}
          query={query}
          selected={selected}
          onSelectedChange={setSelected}
          onRequestMutation={requestMutation}
        />
      )}
      {snapshot?.record && model && (
        <AdminRecordDetail
          model={model}
          registry={registry}
          record={snapshot.record}
          data={snapshot.data}
          page={snapshot.page ?? 1}
          pageSize={snapshot.pageSize ?? 25}
          revision={revision}
          back={back}
          pathname={pathname}
          query={query}
          editFieldErrors={editFieldErrors}
          editErrorCount={editErrorCount}
          onClearEditFieldError={(field) =>
            setEditFieldErrors((current) => omitAdminFieldError(current, field))
          }
          onClearEditFieldErrors={() => {
            setEditFieldErrors({});
            setNotice("");
          }}
          onRequestMutation={requestMutation}
        />
      )}
      {confirm && (
        <AdminConfirmDialog
          confirm={confirm}
          snapshot={snapshot}
          pending={pending}
          error={error}
          finalFocus={() => !suppressDialogReturnFocus.current}
          onClose={() => {
            setError("");
            setConfirm(null);
          }}
          onConfirm={() => void mutate()}
        />
      )}
    </section>
  );
}
