"use client";
import { useLocale, useTranslations } from "next-intl";
import { AccountAccessButton } from "./account-access-button";
import type { AuthLabels } from "./auth-control";
export function ListSessionPrompt({ labels }: { labels: AuthLabels }) {
  const locale = useLocale(),
    t = useTranslations("Lists");
  return (
    <div className="space-y-4 rounded-xl border border-border/60 bg-card p-6 shadow-xs">
      <p className="max-w-prose text-pretty text-muted-foreground">
        {t("signIn")}
      </p>
      <AccountAccessButton
        locale={locale}
        initialView="login"
        labels={labels}
      />
    </div>
  );
}
