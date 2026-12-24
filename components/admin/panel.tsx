"use client";
import { useEffect, useState, useRef } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { activityTypes } from "@/tracks/validation";
import {
  adminModels,
  adminEditableFields as editable,
  type AdminModel,
} from "@/admin/models";
import type {
  AdminOverviewDay,
  AdminPage,
  AdminRecord,
  AdminValue,
  AdminMutationRequest,
} from "@/admin/types";
import { AdminOverviewCharts } from "./overview-charts";
import { AdminPagination } from "./pagination";
import { AdminPhotoPreview } from "./photo-preview";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminSidebar } from "./sidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { toast } from "@/components/ui/toast";

type Snapshot = Partial<AdminPage> & {
  history?: AdminOverviewDay[];
  record?: AdminRecord;
  data?: unknown[];
  cards?: { model: string; filters: Record<string, string>; count: number }[];
  storage?: { files: number; bytes: string };
};
const columns: Record<string, string[]> = {
  track_comments: ["text", "track_id", "author_id", "created_at"],
  track_comment_replies: ["text", "comment_id", "author_id", "created_at"],
  users: [
    "first_name",
    "last_name",
    "email",
    "active",
    "admin",
    "email_confirmed",
    "created_at",
  ],
  tracks: [
    "name",
    "owner_id",
    "activity",
    "visibility",
    "distance_meters",
    "created_at",
  ],
  stored_files: [
    "id",
    "owner_id",
    "purpose",
    "status",
    "byte_size",
    "created_at",
  ],
  track_lists: ["name", "owner_id", "membership_count", "created_at"],
  track_list_memberships: ["list_id", "track_id", "created_at"],
  sessions: ["user_id", "expires_at", "created_at"],
  account_action_tokens: [
    "user_id",
    "purpose",
    "expires_at",
    "consumed_at",
    "revoked_at",
  ],
};

const control =
  "min-h-11 rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] duration-200 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";
export function AdminPanel() {
  const pathname = usePathname(),
    query = useSearchParams();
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
  const t = useTranslations("Admin"),
    locale = useLocale(),
    router = useRouter(),
    pathname = usePathname(),
    query = useSearchParams();
  const parts = pathname.split("/").filter(Boolean),
    model = parts[1] as AdminModel | undefined,
    id = parts[2] ? decodeURIComponent(parts[2]) : undefined;
  const valid = !!model && Object.hasOwn(adminModels, model),
    registry = valid ? adminModels[model!] : undefined;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null),
    [error, setError] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [revision, setRevision] = useState(0),
    [pending, setPending] = useState(false),
    [confirm, setConfirm] = useState<AdminMutationRequest | null>(null),
    [notice, setNotice] = useState("");
  const mutationRequest = useRef<AbortController | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const key = pathname + "?" + query.toString();
  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    const clear = () => {
      mutationRequest.current?.abort();
      setPending(false);
      setSnapshot(null);
      setSelected([]);
      setConfirm(null);
    };
    clear();
    // Discard errors with the authorized snapshot whenever the request changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError("");
    async function load() {
      try {
        const endpoint = model
          ? `/api/admin/${encodeURIComponent(model)}${id ? "/" + encodeURIComponent(id) : ""}`
          : "/api/admin/overview";
        const params = id
          ? new URLSearchParams({
              page: query.get("page") ?? "1",
              pageSize: query.get("pageSize") ?? "25",
            })
          : new URLSearchParams(query.toString());
        const response = await fetch(endpoint + "?" + params, {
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
  const message = (code: string) =>
    t.has("errors." + code) ? t("errors." + code) : t("errors.unavailable");
  const field = (name: string) =>
    t.has("fields." + name) ? t("fields." + name) : name.replaceAll("_", " ");
  const modelName = (name: string) =>
    t.has("models." + name) ? t("models." + name) : name;
  const value = (v: AdminValue | undefined, fieldName?: string) =>
    v == null
      ? "—"
      : typeof v === "boolean"
        ? t(v ? "yes" : "no")
        : typeof v === "object"
          ? JSON.stringify(v)
          : typeof v === "string" &&
              ["activity", "visibility", "status", "state", "purpose"].includes(
                fieldName ?? "",
              ) &&
              t.has("options." + v)
            ? t("options." + v)
            : String(v);
  function href(changes: Record<string, string>) {
    const next = new URLSearchParams(query.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    return pathname + "?" + next;
  }
  async function mutate() {
    if (!confirm) return;
    const controller = new AbortController();
    mutationRequest.current = controller;
    setPending(true);
    setError("");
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
      if (!response.ok) throw Error(body.error ?? "unavailable");
      setConfirm(null);
      setSelected([]);
      if (confirm.operation === "delete") {
        toast.add({
          type: "success",
          title: t("deleted", { count: confirm.ids.length }),
        });
        if (id) {
          setSnapshot(null);
          router.replace("/admin/" + model + (back ? "?" + back : ""));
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
  const rowLabel = (r: AdminRecord) =>
    String(
      r.values.name || r.values.email || r.values.text || r.values.id || r.id,
    );
  const back = query.get("back") ?? "";
  const storageBytes = Number(snapshot?.storage?.bytes ?? 0);
  const storageUnits = [
    "byte",
    "kilobyte",
    "megabyte",
    "gigabyte",
    "terabyte",
    "petabyte",
  ];
  const storageUnitIndex =
    storageBytes > 0
      ? Math.min(
          Math.floor(Math.log10(storageBytes) / 3),
          storageUnits.length - 1,
        )
      : 0;
  const storageUnit = storageUnits[storageUnitIndex];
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
          {model ? modelName(model) : t("overview")}
        </h1>
        <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground">
          {t("subtitle")}
        </p>
      </header>
      {error && !confirm && (
        <Alert role="alert" variant="destructive">
          {message(error)}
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
        <div role="status" aria-live="polite" className="space-y-6">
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
      {snapshot?.cards && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {snapshot.cards.map((card) => (
            <Link
              prefetch={false}
              href={
                "/admin/" + card.model + "?" + new URLSearchParams(card.filters)
              }
              key={card.model + JSON.stringify(card.filters)}
              className="rounded-xl border border-border/60 bg-card p-5 shadow-xs transition-[background-color,border-color,transform] duration-200 hover:border-ring/50 hover:bg-muted/60 active:translate-y-px"
            >
              <p className="text-sm text-muted-foreground">
                {t(
                  "stats." +
                    (card.model === "users"
                      ? card.filters.active
                        ? "activeUsers"
                        : "totalUsers"
                      : card.filters.visibility
                        ? "publicTracks"
                        : "totalTracks"),
                )}
              </p>
              <p className="mt-3 text-3xl font-semibold tabular-nums">
                {card.count.toLocaleString(locale)}
              </p>
            </Link>
          ))}
          <Link
            prefetch={false}
            href="/admin/stored_files"
            className="rounded-xl border border-border/60 bg-card p-5 shadow-xs transition-[background-color,border-color,transform] duration-200 hover:border-ring/50 hover:bg-muted/60 active:translate-y-px"
          >
            <p className="text-sm text-muted-foreground">
              {t("stats.storageFiles")}
            </p>
            <p className="mt-3 text-3xl font-semibold tabular-nums">
              {(snapshot.storage?.files ?? 0).toLocaleString(locale)}
            </p>
          </Link>
          <Link
            prefetch={false}
            href="/admin/stored_files"
            className="rounded-xl border border-border/60 bg-card p-5 shadow-xs transition-[background-color,border-color,transform] duration-200 hover:border-ring/50 hover:bg-muted/60 active:translate-y-px"
          >
            <p className="text-sm text-muted-foreground">
              {t("stats.storageSize")}
            </p>
            <p className="mt-3 text-3xl font-semibold tabular-nums">
              {new Intl.NumberFormat(locale, {
                style: "unit",
                unit: storageUnit,
                unitDisplay: "narrow",
                maximumFractionDigits: 1,
              }).format(storageBytes / 1000 ** storageUnitIndex)}
            </p>
          </Link>
        </div>
      )}
      {snapshot?.history && <AdminOverviewCharts days={snapshot.history} />}
      {registry && !id && (
        <form
          key={key}
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget),
              params = new URLSearchParams();
            for (const [k, v] of data) if (v) params.set(k, String(v));
            router.push(pathname + "?" + params);
          }}
        >
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            {t("search")}
            <input
              className={control}
              name="q"
              maxLength={200}
              defaultValue={query.get("q") ?? ""}
            />
          </label>
          {registry.filters.map((f) => (
            <label
              key={f}
              className="grid gap-1 text-xs font-medium text-muted-foreground"
            >
              {field(f)}
              {model === "users" &&
              ["active", "admin", "email_confirmed"].includes(f) ? (
                <select
                  className={control}
                  name={f}
                  defaultValue={query.get(f) ?? ""}
                >
                  <option value="" />
                  <option value="true">{t("yes")}</option>
                  <option value="false">{t("no")}</option>
                </select>
              ) : model === "tracks" &&
                ["activity", "difficulty", "visibility"].includes(f) ? (
                <select
                  className={control}
                  name={f}
                  defaultValue={query.get(f) ?? ""}
                >
                  <option value="" />
                  {(f === "activity"
                    ? activityTypes
                    : f === "difficulty"
                      ? ["1", "2", "3", "4", "5"]
                      : ["public", "private"]
                  ).map((option) => (
                    <option key={option} value={option}>
                      {f === "difficulty" ? option : t(`options.${option}`)}
                    </option>
                  ))}
                </select>
              ) : model === "account_action_tokens" && f === "purpose" ? (
                <select
                  className={control}
                  name={f}
                  defaultValue={query.get(f) ?? ""}
                >
                  <option value="" />
                  {["email-confirmation", "password-reset"].map((purpose) => (
                    <option key={purpose} value={purpose}>
                      {t(`options.${purpose}`)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className={control}
                  name={f}
                  defaultValue={query.get(f) ?? ""}
                />
              )}
            </label>
          ))}
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            {t("sort")}
            <select
              className={control}
              name="sort"
              defaultValue={query.get("sort") ?? "created_at"}
            >
              {registry.fields.map((f) => (
                <option key={f} value={f}>
                  {field(f)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            {t("direction")}
            <select
              name="direction"
              className={control}
              defaultValue={query.get("direction") ?? "desc"}
            >
              <option value="desc">{t("descending")}</option>
              <option value="asc">{t("ascending")}</option>
            </select>
          </label>
          <input
            type="hidden"
            name="pageSize"
            value={query.get("pageSize") ?? "25"}
          />
          <Button type="submit" className="min-h-11">
            {t("apply")}
          </Button>
          <Link
            href={pathname}
            prefetch={false}
            className={buttonVariants({
              variant: "outline",
              className: "min-h-11",
            })}
          >
            {t("reset")}
          </Link>
        </form>
      )}
      {snapshot?.rows && registry && (
        <>
          {registry.operation && registry.operation !== "update" && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm tabular-nums text-muted-foreground">
                {t("selected", { count: selected.length })}
              </span>
              <Button
                variant="destructive"
                className="min-h-11"
                disabled={!selected.length}
                onClick={() =>
                  setConfirm({
                    model: model!,
                    operation: registry.operation as "delete" | "revoke",
                    ids: selected,
                  })
                }
              >
                {t(registry.operation)}
              </Button>
            </div>
          )}
          <div className="overflow-x-auto rounded-xl border border-border/60 bg-card shadow-xs">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  {registry.operation && registry.operation !== "update" && (
                    <th className="p-3">
                      <input
                        type="checkbox"
                        aria-label={t("selectPage")}
                        className="relative size-5 accent-primary after:absolute after:-inset-2.5"
                        checked={
                          !!snapshot.rows.length &&
                          selected.length ===
                            snapshot.rows.filter((r) => r.selectable).length
                        }
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? snapshot
                                  .rows!.filter((r) => r.selectable)
                                  .map((r) => r.id)
                              : [],
                          )
                        }
                      />
                    </th>
                  )}
                  {(columns[model!] ?? registry.fields).map((f) => (
                    <th className="p-3 font-medium" key={f}>
                      {field(f)}
                    </th>
                  ))}
                  <th className="p-3 font-medium">{t("details")}</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.rows.map((r) => (
                  <tr
                    key={r.id}
                    className="border-t border-border/60 transition-colors duration-150 hover:bg-muted/40"
                  >
                    {registry.operation && registry.operation !== "update" && (
                      <td className="p-3">
                        {r.selectable && (
                          <input
                            type="checkbox"
                            aria-label={t("selectRecord", {
                              name: rowLabel(r),
                            })}
                            className="relative size-5 accent-primary after:absolute after:-inset-2.5"
                            checked={selected.includes(r.id)}
                            onChange={(e) =>
                              setSelected(
                                e.target.checked
                                  ? [...selected, r.id]
                                  : selected.filter((v) => v !== r.id),
                              )
                            }
                          />
                        )}
                      </td>
                    )}
                    {(columns[model!] ?? registry.fields).map((f) => {
                      const rel = r.related.find((x) => x.field === f);
                      return (
                        <td
                          key={f}
                          className="max-w-64 truncate p-3"
                          title={value(r.values[f], f)}
                        >
                          {rel ? (
                            <Link
                              prefetch={false}
                              className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
                              href={
                                "/admin/" +
                                rel.model +
                                "/" +
                                encodeURIComponent(rel.id)
                              }
                            >
                              {rel.label ?? value(r.values[f], f)}
                            </Link>
                          ) : (
                            value(r.values[f], f)
                          )}
                        </td>
                      );
                    })}
                    <td className="p-3">
                      <Link
                        prefetch={false}
                        className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
                        href={
                          pathname +
                          "/" +
                          encodeURIComponent(r.id) +
                          "?" +
                          new URLSearchParams({ back: query.toString() })
                        }
                      >
                        {t("details")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!snapshot.rows.length && (
              <div className="flex flex-col items-center gap-3 p-8 text-center">
                <p className="text-sm text-muted-foreground">{t("empty")}</p>
                {query.toString().length > 0 && (
                  <Link
                    href={pathname}
                    prefetch={false}
                    className={buttonVariants({
                      variant: "outline",
                      className: "min-h-11",
                    })}
                  >
                    {t("reset")}
                  </Link>
                )}
              </div>
            )}
          </div>
          <AdminPagination
            page={snapshot.page ?? 1}
            totalRecords={snapshot.total ?? 0}
            totalPages={Math.max(
              1,
              Math.ceil((snapshot.total ?? 0) / (snapshot.pageSize ?? 25)),
            )}
            pageSize={snapshot.pageSize ?? 25}
            onPageSizeChange={(pageSize) =>
              router.push(href({ pageSize: String(pageSize), page: "1" }))
            }
            pageHref={(page) => href({ page: String(page) })}
          />
        </>
      )}
      {snapshot?.record && (
        <>
          <Link
            className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 transition-colors hover:text-primary"
            prefetch={false}
            href={"/admin/" + model + (back ? "?" + back : "")}
          >
            {t("back")}
          </Link>
          {model === "track_photos" && (
            <AdminPhotoPreview
              key={"preview:" + snapshot.record.id + revision}
              id={String(snapshot.record.values.id)}
            />
          )}
          <dl className="divide-y divide-border/60 rounded-xl border border-border/60 bg-card px-5 shadow-xs">
            {Object.entries(snapshot.record.values).map(([f, v]) => {
              const rel = snapshot.record!.related.find((r) => r.field === f);
              return (
                <div
                  className="grid gap-2 py-4 sm:grid-cols-[180px_minmax(0,1fr)]"
                  key={f}
                >
                  <dt className="text-sm text-muted-foreground">{field(f)}</dt>
                  <dd className="whitespace-pre-wrap break-all text-sm tabular-nums">
                    {rel ? (
                      <Link
                        prefetch={false}
                        className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
                        href={
                          "/admin/" +
                          rel.model +
                          "/" +
                          encodeURIComponent(rel.id)
                        }
                      >
                        {rel.label ?? value(v, f)}
                      </Link>
                    ) : (
                      value(v, f)
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          {model === "track_photos" && (
            <a
              className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 transition-colors hover:text-primary"
              href={`/api/admin/photos/${snapshot.record.values.id}/original`}
            >
              {t("photoOriginal")}
            </a>
          )}
          {editable[model!] && (
            <EditForm
              key={snapshot.record.id + revision}
              model={model!}
              record={snapshot.record}
              onSave={(values) =>
                setConfirm({
                  model: model!,
                  operation: "update",
                  ids: [snapshot.record!.id],
                  values,
                })
              }
            />
          )}
          {registry?.operation && registry.operation !== "update" && (
            <Button
              variant="destructive"
              className="min-h-11"
              onClick={() =>
                setConfirm({
                  model: model!,
                  operation: registry.operation as "delete" | "revoke",
                  ids: [snapshot.record!.id],
                })
              }
            >
              {t(registry.operation)}
            </Button>
          )}
          {snapshot.data && (
            <>
              <pre className="max-h-96 overflow-auto rounded-xl border border-border/60 bg-muted p-4 font-mono text-xs leading-relaxed tabular-nums">
                {JSON.stringify(snapshot.data, null, 2)}
              </pre>
              <AdminPagination
                page={snapshot.page ?? 1}
                hasNext={
                  snapshot.data.length === (snapshot.pageSize ?? 25) &&
                  (snapshot.page ?? 1) < 4000
                }
                pageSize={snapshot.pageSize ?? 25}
                onPageSizeChange={(pageSize) =>
                  router.push(href({ pageSize: String(pageSize), page: "1" }))
                }
                pageHref={(page) => href({ page: String(page) })}
              />
            </>
          )}
        </>
      )}
      {confirm && (
        <Dialog
          open
          disablePointerDismissal={pending}
          onOpenChange={(open, details) => {
            if (open) return;
            if (pending) details.cancel();
            else {
              setError("");
              setConfirm(null);
            }
          }}
        >
          <DialogContent
            aria-labelledby="admin-confirm-title"
            aria-describedby="admin-confirm-description"
            aria-busy={pending}
            initialFocus={cancelRef}
            closeButtonProps={{ disabled: pending }}
          >
            <DialogHeader>
              <DialogTitle
                id="admin-confirm-title"
                className="pr-10 text-xl font-semibold tracking-tight text-balance"
              >
                {t("confirm")}
              </DialogTitle>
              <DialogDescription
                id="admin-confirm-description"
                className="max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground"
              >
                {t(
                  confirm.operation === "update"
                    ? ["track_comments", "track_comment_replies"].includes(
                        confirm.model,
                      )
                      ? "discussionUpdateConsequences"
                      : "updateConsequences"
                    : confirm.operation === "revoke"
                      ? "revokeConsequences"
                      : confirm.model === "track_comments"
                        ? "commentDeleteConsequences"
                        : confirm.model === "track_comment_replies"
                          ? "replyDeleteConsequences"
                          : "deleteConsequences",
                )}
              </DialogDescription>
            </DialogHeader>
            <ul className="max-h-48 space-y-1.5 overflow-auto rounded-lg border border-border/60 bg-muted/40 p-3 text-sm">
              {confirm.ids.map((id) => (
                <li key={id} className="break-all">
                  {rowLabel(
                    snapshot?.rows?.find((r) => r.id === id) ??
                      snapshot?.record ?? {
                        id,
                        values: {},
                        related: [],
                        selectable: false,
                      },
                  )}
                </li>
              ))}
            </ul>
            {confirm.values && (
              <dl className="max-h-48 divide-y divide-border/60 overflow-auto rounded-lg border border-border/60 bg-muted/40 px-3 text-sm tabular-nums">
                {Object.entries(confirm.values).map(([k, v]) => (
                  <div
                    key={k}
                    className="grid gap-1 py-2 sm:grid-cols-[120px_minmax(0,1fr)]"
                  >
                    <dt className="text-muted-foreground">{field(k)}</dt>
                    <dd className="break-all font-medium">{value(v, k)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {error && (
              <Alert role="alert" variant="destructive">
                {message(error)}
              </Alert>
            )}
            <DialogFooter>
              <Button
                ref={cancelRef}
                variant="outline"
                className="min-h-11"
                disabled={pending}
                onClick={() => {
                  setError("");
                  setConfirm(null);
                }}
              >
                {t("cancel")}
              </Button>
              <Button
                variant={
                  confirm.operation === "update" ? "default" : "destructive"
                }
                className="min-h-11"
                disabled={pending}
                onClick={() => void mutate()}
              >
                {t(pending ? "saving" : "confirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
function EditForm({
  model,
  record,
  onSave,
}: {
  model: string;
  record: AdminRecord;
  onSave(values: Record<string, AdminValue>): void;
}) {
  const t = useTranslations("Admin");
  const tags = Array.isArray(record.values.tags)
    ? record.values.tags.map(String)
    : [];

  return (
    <form
      className="space-y-4 rounded-xl border border-border/60 bg-card p-5 shadow-xs"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget),
          values: Record<string, AdminValue> = {};
        for (const f of editable[model]) {
          const v = String(data.get(f) ?? "");
          values[f] = ["active", "admin"].includes(f)
            ? v === "true"
            : f === "difficulty"
              ? Number(v)
              : f === "tags"
                ? v
                    .split("\n")
                    .map((s) => s.trim())
                    .filter(Boolean)
                : f === "display_name"
                  ? v || null
                  : v;
        }
        onSave(values);
      }}
    >
      <h2 className="text-lg font-semibold tracking-tight">{t("edit")}</h2>
      {editable[model].map((f) => (
        <label key={f} className="grid gap-2 text-sm font-medium">
          {t("fields." + f)}
          {["active", "admin"].includes(f) ? (
            <select
              className={control}
              name={f}
              defaultValue={String(record.values[f])}
            >
              <option value="true">{t("yes")}</option>
              <option value="false">{t("no")}</option>
            </select>
          ) : f === "activity" || f === "visibility" ? (
            <select
              className={control}
              name={f}
              defaultValue={String(record.values[f])}
            >
              {(f === "activity" ? activityTypes : ["private", "public"]).map(
                (option) => (
                  <option key={option} value={option}>
                    {t("options." + option)}
                  </option>
                ),
              )}
            </select>
          ) : f === "text" ? (
            <textarea
              className={control}
              name={f}
              rows={6}
              required
              defaultValue={String(record.values[f] ?? "")}
            />
          ) : f === "tags" ? (
            <textarea
              key={tags.join("\n")}
              className={control}
              name={f}
              defaultValue={tags.join("\n")}
              placeholder={t("tagsHint")}
            />
          ) : (
            <input
              className={control}
              name={f}
              type={
                f === "email"
                  ? "email"
                  : f === "date_of_birth"
                    ? "date"
                    : f === "difficulty"
                      ? "number"
                      : "text"
              }
              min={f === "difficulty" ? 1 : undefined}
              max={f === "difficulty" ? 5 : undefined}
              defaultValue={String(record.values[f] ?? "").slice(
                0,
                f === "date_of_birth" ? 10 : undefined,
              )}
            />
          )}
        </label>
      ))}
      <Button type="submit" className="min-h-11">
        {t("save")}
      </Button>
    </form>
  );
}
