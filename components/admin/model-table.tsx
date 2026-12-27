"use client";

import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import type { AdminMutationRequest, AdminRecord } from "@/admin/types";
import { Button, buttonVariants } from "@/components/ui/button";
import { AdminPagination } from "./pagination";
import {
  buildAdminDetailHref,
  buildAdminHref,
  buildAdminRelatedHref,
  formatAdminField,
  formatAdminRowLabel,
  formatAdminValue,
  getAdminModelColumns,
  type AdminModelConfig,
  type AdminQueryParams,
} from "./shared";

export function AdminModelTable({
  model,
  registry,
  rows,
  page,
  total,
  pageSize,
  pathname,
  query,
  selected,
  onSelectedChange,
  onRequestMutation,
}: {
  model: string;
  registry: AdminModelConfig;
  rows: AdminRecord[];
  page: number;
  total: number;
  pageSize: number;
  pathname: string;
  query: AdminQueryParams;
  selected: string[];
  onSelectedChange(ids: string[]): void;
  onRequestMutation(request: AdminMutationRequest): void;
}) {
  const t = useTranslations("Admin");
  const router = useRouter();
  const visibleColumns = getAdminModelColumns(model, registry.fields);
  const canBulkAction = !!registry.operation && registry.operation !== "update";
  const selectableRows = rows.filter((row) => row.selectable);

  return (
    <>
      {canBulkAction && registry.operation && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm tabular-nums text-muted-foreground">
            {t("selected", { count: selected.length })}
          </span>
          <Button
            variant="destructive"
            className="min-h-11"
            disabled={!selected.length}
            onClick={() =>
              onRequestMutation({
                model,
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
              {canBulkAction && (
                <th className="p-3">
                  <input
                    type="checkbox"
                    aria-label={t("selectPage")}
                    className="relative size-5 accent-primary after:absolute after:-inset-2.5"
                    checked={
                      !!rows.length && selected.length === selectableRows.length
                    }
                    onChange={(event) =>
                      onSelectedChange(
                        event.target.checked
                          ? selectableRows.map((row) => row.id)
                          : [],
                      )
                    }
                  />
                </th>
              )}
              {visibleColumns.map((column) => (
                <th className="p-3 font-medium" key={column}>
                  {formatAdminField(t, column)}
                </th>
              ))}
              <th className="p-3 font-medium">{t("details")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="border-t border-border/60 transition-colors duration-150 hover:bg-muted/40"
              >
                {canBulkAction && (
                  <td className="p-3">
                    {row.selectable && (
                      <input
                        type="checkbox"
                        aria-label={t("selectRecord", {
                          name: formatAdminRowLabel(row),
                        })}
                        className="relative size-5 accent-primary after:absolute after:-inset-2.5"
                        checked={selected.includes(row.id)}
                        onChange={(event) =>
                          onSelectedChange(
                            event.target.checked
                              ? [...selected, row.id]
                              : selected.filter((id) => id !== row.id),
                          )
                        }
                      />
                    )}
                  </td>
                )}
                {visibleColumns.map((column) => {
                  const related = row.related.find(
                    (item) => item.field === column,
                  );
                  const display = formatAdminValue(
                    t,
                    row.values[column],
                    column,
                  );
                  return (
                    <td
                      key={column}
                      className="max-w-64 truncate p-3"
                      title={display}
                    >
                      {related ? (
                        <Link
                          prefetch={false}
                          className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
                          href={buildAdminRelatedHref(
                            related.model,
                            related.id,
                          )}
                        >
                          {related.label ?? display}
                        </Link>
                      ) : (
                        display
                      )}
                    </td>
                  );
                })}
                <td className="p-3">
                  <Link
                    prefetch={false}
                    className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
                    href={buildAdminDetailHref(pathname, row.id, query)}
                  >
                    {t("details")}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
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
        page={page}
        totalRecords={total}
        totalPages={Math.max(1, Math.ceil(total / pageSize))}
        pageSize={pageSize}
        onPageSizeChange={(nextPageSize) =>
          router.push(
            buildAdminHref(pathname, query, {
              pageSize: String(nextPageSize),
              page: "1",
            }),
          )
        }
        pageHref={(nextPage) =>
          buildAdminHref(pathname, query, { page: String(nextPage) })
        }
      />
    </>
  );
}
