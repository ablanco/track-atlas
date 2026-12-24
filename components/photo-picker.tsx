"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useId, useRef, useState } from "react";
import type { PhotoDraftController } from "./use-photo-drafts";
export type { PhotoDraft } from "@/tracks/photo-drafts";
import { useTranslations } from "next-intl";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { ArrowRightIcon } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { ArrowUpIcon } from "@phosphor-icons/react/dist/csr/ArrowUp";
import { ArrowDownIcon } from "@phosphor-icons/react/dist/csr/ArrowDown";
import { TrashIcon } from "@phosphor-icons/react/dist/csr/Trash";
import { UploadSimpleIcon } from "@phosphor-icons/react/dist/csr/UploadSimple";
import { cn } from "cn";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Progress } from "./ui/progress";
export function PhotoPicker({
  photos,
  disabled = false,
}: {
  photos: PhotoDraftController;
  disabled?: boolean;
}) {
  const t = useTranslations("Photos");
  const headingId = useId();
  const drag = useRef<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const { draft, rows: value } = photos;
  useEffect(
    () => () => {
      drag.current = null;
    },
    [],
  );
  function select(files: FileList | null) {
    if (!disabled && files) draft.add(files);
  }
  function move(key: string, target: number) {
    if (!disabled) draft.move(key, target);
  }
  return (
    <section
      aria-labelledby={headingId}
      className="space-y-3"
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled && !drag.current) setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (disabled) return;
        if (drag.current) {
          drag.current = null;
          return;
        }
        select(e.dataTransfer.files);
      }}
    >
      <h2
        id={headingId}
        className="text-xl font-semibold tracking-tight text-balance"
      >
        {t("title")}
      </h2>
      <label
        className={cn(
          "flex flex-col gap-3 rounded-lg border border-dashed p-4 transition-colors duration-200 ease-out hover:border-primary/60 hover:bg-muted/40",
          dragOver && !disabled && "border-primary bg-accent/40",
        )}
      >
        <span className="flex items-center gap-2 text-sm font-medium">
          <UploadSimpleIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          {t("picker")}
        </span>
        <Input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/avif"
          disabled={disabled || value.length >= 20}
          className="min-h-11"
          onChange={(e) => {
            select(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      <p className="text-sm text-muted-foreground">{t("limits")}</p>
      <ol className="grid gap-4 sm:grid-cols-2">
        {value.map((photo, index) => {
          return (
            <li
              key={photo.key}
              draggable={!disabled}
              onDragEnd={() => {
                drag.current = null;
                setDragOver(false);
              }}
              onDragStart={() => {
                if (!disabled) drag.current = photo.key;
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                setDragOver(false);
                if (disabled) {
                  e.preventDefault();
                  e.stopPropagation();
                  return;
                }
                if (drag.current) {
                  e.preventDefault();
                  e.stopPropagation();
                  move(drag.current, index);
                  drag.current = null;
                }
              }}
              className="flex flex-col gap-2.5 rounded-xl border border-border/60 bg-card p-3.5 shadow-xs"
            >
              <img
                src={photo.preview}
                alt={photo.caption || `${t("title")} ${index + 1}`}
                className="h-32 w-full rounded-lg bg-muted/20 object-contain"
              />
              <label className="grid gap-1">
                <span className="text-sm font-medium">{t("caption")}</span>
                <Input
                  disabled={disabled}
                  maxLength={500}
                  value={photo.caption}
                  className="min-h-11"
                  onChange={(e) =>
                    !disabled && draft.caption(photo.key, e.target.value)
                  }
                />
              </label>
              {photo.status !== "ready" && (
                <div className="space-y-1.5">
                  {(photo.status === "queued" ||
                    photo.status === "uploading") && (
                    <Progress value={photo.progress} aria-hidden="true" />
                  )}
                  <p
                    role="status"
                    className="text-xs text-muted-foreground tabular-nums"
                  >
                    {t(photo.expired ? "expired" : photo.status)}{" "}
                    {photo.progress}%
                  </p>
                </div>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                {photo.status === "failed" && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    disabled={disabled}
                    onClick={() => {
                      if (disabled) return;
                      draft.retry(photo.key);
                    }}
                  >
                    {t("retry")}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={disabled || index === 0}
                  onClick={() => move(photo.key, index - 1)}
                >
                  <ArrowLeftIcon
                    aria-hidden="true"
                    className="hidden sm:block"
                    data-icon="inline-start"
                  />
                  <ArrowUpIcon
                    aria-hidden="true"
                    className="sm:hidden"
                    data-icon="inline-start"
                  />
                  {t("up")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={disabled || index === value.length - 1}
                  onClick={() => move(photo.key, index + 1)}
                >
                  {t("down")}
                  <ArrowRightIcon
                    aria-hidden="true"
                    className="hidden sm:block"
                    data-icon="inline-end"
                  />
                  <ArrowDownIcon
                    aria-hidden="true"
                    className="sm:hidden"
                    data-icon="inline-end"
                  />
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="min-h-11"
                  disabled={disabled}
                  onClick={() => {
                    if (disabled) return;
                    draft.remove(photo.key);
                  }}
                >
                  <TrashIcon aria-hidden="true" data-icon="inline-start" />
                  {t("remove")}
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
