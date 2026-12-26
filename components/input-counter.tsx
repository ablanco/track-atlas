"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import {
  getCounterAnnouncement,
  getCounterState,
  type CounterStatus,
  type CounterUnit,
} from "@/lib/input-counter";

const toneClasses: Record<CounterStatus, string> = {
  normal: "text-muted-foreground",
  approaching: "font-medium text-foreground",
  limit: "font-medium text-foreground",
  exceeded: "font-medium text-destructive",
};

export function InputCounter({
  id,
  count,
  max,
  unit,
  className,
}: {
  id: string;
  count: number;
  max: number;
  unit: CounterUnit;
  className?: string;
}) {
  const t = useTranslations("InputCounter");
  const safeCount = Math.max(0, count);
  const safeMax = Math.max(0, max);
  const state = getCounterState(safeCount, safeMax);
  const [tracked, setTracked] = useState<{
    status: CounterStatus;
    announcement: string;
  }>(() => ({
    status: state.status,
    announcement: "",
  }));

  if (tracked.status !== state.status) {
    const transition = getCounterAnnouncement(tracked.status, state);
    let announcement = tracked.announcement;
    if (transition?.kind === "clear") {
      announcement = "";
    } else if (transition?.kind === "approaching") {
      announcement = t(`${unit}.approaching`, {
        remaining: transition.remaining,
      });
    } else if (transition?.kind === "limit") {
      announcement = t(`${unit}.limit`, { max: safeMax });
    } else if (transition?.kind === "exceeded") {
      announcement = t(`${unit}.exceeded`, {
        excess: transition.excess,
      });
    }
    setTracked({ status: state.status, announcement });
  }

  return (
    <>
      <span
        id={id}
        data-status={state.status}
        className={cn(
          "text-xs tabular-nums whitespace-nowrap shrink-0",
          toneClasses[state.status],
          className,
        )}
      >
        {t(`${unit}.count`, { count: safeCount, max: safeMax })}
      </span>
      <span aria-live="polite" aria-atomic="true" className="sr-only">
        {tracked.announcement}
      </span>
    </>
  );
}
