import { getTranslations } from "next-intl/server";
import { Skeleton } from "@/components/ui/skeleton";

export default async function Loading() {
  const t = await getTranslations("Legal");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full max-w-3xl flex-1 px-5 pt-10 pb-16 sm:px-8 sm:pt-14 sm:pb-20"
    >
      <div role="status" className="space-y-6">
        <span className="sr-only">{t("loading")}</span>
        <div className="space-y-3">
          <Skeleton className="h-9 w-2/3 max-w-sm" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="space-y-3 rounded-xl border border-border/60 bg-card p-5 shadow-xs">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-5 w-3/5" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-5 w-2/3" />
        </div>
        <div className="space-y-3 pt-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-full max-w-[65ch]" />
          <Skeleton className="h-4 w-11/12 max-w-[65ch]" />
          <Skeleton className="h-4 w-4/5 max-w-[65ch]" />
        </div>
      </div>
    </main>
  );
}
