"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AdminOverviewDay } from "@/admin/types";
import { AdminOverviewCharts } from "./overview-charts";
import {
  formatAdminStorageSize,
  getAdminOverviewCardKey,
  type AdminOverviewCard,
  type AdminOverviewStorage,
} from "./shared";

export function AdminOverview({
  cards,
  storage,
  history,
}: {
  cards?: AdminOverviewCard[];
  storage?: AdminOverviewStorage;
  history?: AdminOverviewDay[];
}) {
  const t = useTranslations("Admin");
  const locale = useLocale();

  return (
    <>
      {cards && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => (
            <Link
              prefetch={false}
              href={
                "/admin/" + card.model + "?" + new URLSearchParams(card.filters)
              }
              key={card.model + JSON.stringify(card.filters)}
              className="rounded-xl border border-border/60 bg-card p-5 shadow-xs transition-[background-color,border-color,transform] duration-200 hover:border-ring/50 hover:bg-muted/60 active:translate-y-px"
            >
              <p className="text-sm text-muted-foreground">
                {t(getAdminOverviewCardKey(card))}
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
              {(storage?.files ?? 0).toLocaleString(locale)}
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
              {formatAdminStorageSize(storage?.bytes, locale)}
            </p>
          </Link>
        </div>
      )}
      {history && <AdminOverviewCharts days={history} />}
    </>
  );
}
