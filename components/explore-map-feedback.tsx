"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function ExploreMapLoading() {
  const t = useTranslations("Tracks.map");
  return (
    <div className="relative flex h-full min-h-80 w-full items-center justify-center bg-muted/40 p-4">
      <div
        aria-hidden="true"
        className="absolute top-2 left-2 w-44 space-y-2 rounded-lg border border-border/60 bg-popover/80 p-2 shadow-xs"
      >
        <Skeleton className="h-9 w-full" />
        <div className="flex gap-2">
          <Skeleton className="h-9 flex-1" />
          <Skeleton className="size-9" />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="absolute top-2 right-2 flex flex-col gap-1 rounded-lg border border-border/60 bg-popover/80 p-1 shadow-xs"
      >
        <Skeleton className="size-11" />
        <Skeleton className="size-11" />
        <Skeleton className="size-11" />
      </div>
      <p
        role="status"
        className="rounded-md border border-border/80 bg-popover/95 px-3 py-1.5 text-sm text-muted-foreground shadow-sm backdrop-blur-xs"
      >
        {t("loading")}
      </p>
    </div>
  );
}

export function ExploreMapFailure({ controls }: { controls?: ReactNode }) {
  const t = useTranslations("ExploreMap");
  return (
    <div className="space-y-4 p-4">
      {controls}
      <Alert variant="destructive">
        <WarningCircleIcon aria-hidden="true" />
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-pretty">{t("failure")}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={() => window.location.reload()}
          >
            {t("reload")}
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
