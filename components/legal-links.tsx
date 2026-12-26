"use client";

import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

function LegalLinksNav({ pathname }: { pathname: string | null }) {
  const t = useTranslations("Legal");
  const isTerms =
    pathname === "/legal/terms" ||
    (pathname !== null && pathname.startsWith("/legal/terms/"));
  const isPrivacy =
    pathname === "/legal/privacy" ||
    (pathname !== null && pathname.startsWith("/legal/privacy/"));
  const linkClass = (active: boolean) =>
    active
      ? "inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 transition-colors"
      : "inline-flex min-h-11 items-center underline-offset-4 transition-colors hover:underline";
  return (
    <nav
      aria-label={t("menu")}
      className="flex flex-wrap gap-x-4 gap-y-1 text-sm"
    >
      <Link
        aria-current={isTerms ? "page" : undefined}
        className={linkClass(isTerms)}
        href="/legal/terms"
      >
        {t("terms")}
      </Link>
      <Link
        aria-current={isPrivacy ? "page" : undefined}
        className={linkClass(isPrivacy)}
        href="/legal/privacy"
      >
        {t("privacy")}
      </Link>
    </nav>
  );
}

function ActiveLegalLinks() {
  return <LegalLinksNav pathname={usePathname()} />;
}

export function LegalLinks() {
  return (
    <Suspense fallback={<LegalLinksNav pathname={null} />}>
      <ActiveLegalLinks />
    </Suspense>
  );
}
