"use client";

import { useTranslations } from "next-intl";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";

export function MapLoading() {
  const t = useTranslations("Tracks.map");
  return (
    <div
      role="status"
      className="h-[24rem] w-full overflow-hidden rounded-xl border border-border/60 bg-card/50 sm:h-[28rem] lg:h-[32rem]"
    >
      <Skeleton className="h-full w-full rounded-xl" />
      <span className="sr-only">{t("loading")}</span>
    </div>
  );
}

export function MapFailure() {
  const t = useTranslations("Tracks.map");
  return (
    <Alert variant="destructive">
      <WarningCircleIcon aria-hidden="true" />
      <AlertDescription className="space-y-3 [&_p:not(:last-child)]:mb-0">
        <p className="max-w-prose text-pretty">{t("failure")}</p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => window.location.reload()}
        >
          {t("retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}
