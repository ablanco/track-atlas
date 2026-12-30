"use client";

import { useTranslations } from "next-intl";
import { cn } from "cn";
import { Button } from "./ui/button";

export const WAYPOINT_POPUP_PAGE_SIZE = 50;

export function WaypointPages({
  page,
  size,
  total,
  change,
  tabIndex,
  className,
}: {
  page: number;
  size: number;
  total: number;
  change: (page: number) => void;
  tabIndex?: number;
  className?: string;
}) {
  const t = useTranslations("Tracks.map");
  return (
    <div
      role="group"
      aria-label={t("waypointPages")}
      className={cn("flex flex-wrap items-center gap-1 text-xs", className)}
    >
      <span aria-live="polite" className="tabular-nums">
        {t("waypointRange", {
          first: page * size + 1,
          last: Math.min((page + 1) * size, total),
          total,
        })}
      </span>
      <Button
        type="button"
        variant="outline"
        tabIndex={tabIndex}
        className="min-h-11"
        disabled={page === 0}
        onClick={(event) => {
          event.stopPropagation();
          change(page - 1);
        }}
      >
        {t("previousWaypoints")}
      </Button>
      <Button
        type="button"
        variant="outline"
        tabIndex={tabIndex}
        className="min-h-11"
        disabled={(page + 1) * size >= total}
        onClick={(event) => {
          event.stopPropagation();
          change(page + 1);
        }}
      >
        {t("nextWaypoints")}
      </Button>
    </div>
  );
}
