import type { ReactNode } from "react";
import { cn } from "cn";
import { Link } from "@/i18n/navigation";
import { buttonVariants } from "@/components/ui/button";
import { NotFoundCard } from "./not-found-card";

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
    <NotFoundCard
      icon={icon}
      title={title}
      description={description}
      code={code}
      actions={
        <>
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
        </>
      }
    />
  );
}
