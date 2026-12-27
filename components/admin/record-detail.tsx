"use client";

import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { adminEditableFields } from "@/admin/models";
import type {
  AdminFieldErrors,
  AdminMutationRequest,
  AdminRecord,
} from "@/admin/types";
import { Button } from "@/components/ui/button";
import { AdminEditForm } from "./edit-form";
import { AdminPagination } from "./pagination";
import { AdminPhotoPreview } from "./photo-preview";
import { AdminTrackDataSamples } from "./track-data-samples";
import {
  buildAdminHref,
  buildAdminListHref,
  buildAdminRelatedHref,
  formatAdminField,
  formatAdminValue,
  type AdminModelConfig,
  type AdminQueryParams,
} from "./shared";

export function AdminRecordDetail({
  model,
  registry,
  record,
  data,
  page,
  pageSize,
  revision,
  back,
  pathname,
  query,
  editFieldErrors,
  editErrorCount,
  onClearEditFieldError,
  onClearEditFieldErrors,
  onRequestMutation,
}: {
  model: string;
  registry?: AdminModelConfig;
  record: AdminRecord;
  data?: unknown[];
  page: number;
  pageSize: number;
  revision: number;
  back: string;
  pathname: string;
  query: AdminQueryParams;
  editFieldErrors?: AdminFieldErrors;
  editErrorCount?: number;
  onClearEditFieldError?(field: string): void;
  onClearEditFieldErrors?(): void;
  onRequestMutation(request: AdminMutationRequest): void;
}) {
  const t = useTranslations("Admin");
  const router = useRouter();

  return (
    <>
      <Link
        className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 transition-colors hover:text-primary"
        prefetch={false}
        href={buildAdminListHref(model, back)}
      >
        {t("back")}
      </Link>
      {model === "track_photos" && (
        <AdminPhotoPreview
          key={"preview:" + record.id + revision}
          id={String(record.values.id)}
        />
      )}
      <dl className="divide-y divide-border/60 rounded-xl border border-border/60 bg-card px-5 shadow-xs">
        {Object.entries(record.values).map(([field, rawValue]) => {
          const related = record.related.find((item) => item.field === field);
          const display = formatAdminValue(t, rawValue, field);
          return (
            <div
              className="grid gap-2 py-4 sm:grid-cols-[180px_minmax(0,1fr)]"
              key={field}
            >
              <dt className="text-sm text-muted-foreground">
                {formatAdminField(t, field)}
              </dt>
              <dd className="whitespace-pre-wrap break-all text-sm tabular-nums">
                {related ? (
                  <Link
                    prefetch={false}
                    className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors hover:text-primary"
                    href={buildAdminRelatedHref(related.model, related.id)}
                  >
                    {related.label ?? display}
                  </Link>
                ) : (
                  display
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      {model === "track_photos" && (
        <a
          className="inline-flex min-h-11 items-center text-sm underline underline-offset-4 transition-colors hover:text-primary"
          href={`/api/admin/photos/${record.values.id}/original`}
        >
          {t("photoOriginal")}
        </a>
      )}
      {adminEditableFields[model] && (
        <AdminEditForm
          key={record.id + revision}
          model={model}
          record={record}
          serverErrors={editFieldErrors}
          serverErrorCount={editErrorCount}
          onClearServerError={onClearEditFieldError}
          onClearServerErrors={onClearEditFieldErrors}
          onSave={(values) =>
            onRequestMutation({
              model,
              operation: "update",
              ids: [record.id],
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
            onRequestMutation({
              model,
              operation: registry.operation as "delete" | "revoke",
              ids: [record.id],
            })
          }
        >
          {t(registry.operation)}
        </Button>
      )}
      {data && (
        <>
          {model === "track_data" ? (
            <AdminTrackDataSamples data={data} />
          ) : (
            <pre className="max-h-96 overflow-auto rounded-xl border border-border/60 bg-muted p-4 font-mono text-xs leading-relaxed tabular-nums">
              {JSON.stringify(data, null, 2)}
            </pre>
          )}
          <AdminPagination
            page={page}
            hasNext={data.length === pageSize && page < 4000}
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
      )}
    </>
  );
}
