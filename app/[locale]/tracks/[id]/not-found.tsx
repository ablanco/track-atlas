import { getTranslations } from "next-intl/server";
import { CompassIcon } from "@phosphor-icons/react/dist/ssr/Compass";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr/ArrowUpRight";
import { Link } from "@/i18n/navigation";

export default async function TrackNotFound() {
  const t = await getTranslations("Tracks");
  const nav = await getTranslations("Navigation");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex flex-1 items-center justify-center px-5 py-16 sm:px-8 sm:py-24"
    >
      <section className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 text-center shadow-sm sm:p-10">
        <div className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          <CompassIcon
            size={28}
            weight="duotone"
            aria-hidden="true"
            focusable="false"
          />
        </div>
        <p className="mt-6 font-mono text-xs font-semibold tracking-wider text-muted-foreground tabular-nums">
          404
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
          {t("notFound")}
        </h1>
        <p className="mx-auto mt-3 max-w-[42ch] text-sm leading-relaxed text-pretty text-muted-foreground sm:text-base">
          {t("notFoundHint")}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/tracks"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-[color,background-color,transform] duration-200 ease-out hover:bg-primary/85 active:scale-[0.98]"
          >
            {nav("explore")}
            <ArrowUpRightIcon size={16} aria-hidden="true" focusable="false" />
          </Link>
          <Link
            href="/tracks/upload"
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground shadow-xs transition-[color,background-color,border-color,transform] duration-200 ease-out hover:bg-muted active:scale-[0.98]"
          >
            {t("title")}
          </Link>
        </div>
      </section>
    </main>
  );
}
