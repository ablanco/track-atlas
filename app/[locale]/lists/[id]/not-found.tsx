import { getTranslations } from "next-intl/server";
import { ArrowLeftIcon } from "@phosphor-icons/react/dist/ssr/ArrowLeft";
import { BookmarkSimpleIcon } from "@phosphor-icons/react/dist/ssr/BookmarkSimple";
import { Link } from "@/i18n/navigation";

export default async function ListNotFound() {
  const t = await getTranslations("Lists");
  const notFoundT = await getTranslations("NotFound");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex flex-1 items-center justify-center px-5 py-16 sm:px-8 sm:py-24"
    >
      <section className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 text-center shadow-sm sm:p-10">
        <div className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          <BookmarkSimpleIcon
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
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/lists"
            prefetch={false}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-[color,background-color,transform] duration-200 ease-out hover:bg-primary/85 active:scale-[0.98]"
          >
            <ArrowLeftIcon size={16} aria-hidden="true" focusable="false" />
            {t("title")}
          </Link>
          <Link
            href="/tracks"
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground shadow-xs transition-[color,background-color,border-color,transform] duration-200 ease-out hover:bg-muted active:scale-[0.98]"
          >
            {notFoundT("explore")}
          </Link>
        </div>
      </section>
    </main>
  );
}
