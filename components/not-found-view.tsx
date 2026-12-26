import type { ReactNode } from "react";
import { cn } from "cn";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";

export function NotFoundView({
  icon,
  title,
  description,
  primaryHref,
  primaryLabel,
  primaryPrefetch,
  secondaryHref,
  secondaryLabel,
  code = "404",
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  primaryHref: string;
  primaryLabel: ReactNode;
  primaryPrefetch?: boolean;
  secondaryHref: string;
  secondaryLabel: ReactNode;
  code?: string;
}) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex flex-1 items-center justify-center px-5 py-16 sm:px-8 sm:py-24"
    >
      <section className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 text-center shadow-sm sm:p-10">
        <div className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          {icon}
        </div>
        <p className="mt-6 font-mono text-xs font-semibold tracking-wider text-muted-foreground tabular-nums">
          {code}
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
          {title}
        </h1>
        {description && (
          <p className="mx-auto mt-3 max-w-[42ch] text-sm leading-relaxed text-pretty text-muted-foreground sm:text-base">
            {description}
          </p>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={primaryHref}
            prefetch={primaryPrefetch}
            className={cn(
              buttonVariants({ variant: "default" }),
              "min-h-11 gap-2 px-5",
            )}
          >
            {primaryLabel}
          </Link>
          <Link
            href={secondaryHref}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "min-h-11 px-5",
            )}
          >
            {secondaryLabel}
          </Link>
        </div>
      </section>
    </main>
  );
}
