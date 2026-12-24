"use client";
import { Fragment, useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { cn } from "cn";
import { Link, useRouter } from "@/i18n/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { UserMinusIcon } from "@phosphor-icons/react/dist/csr/UserMinus";
import { UsersIcon } from "@phosphor-icons/react/dist/csr/Users";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/csr/WarningCircle";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import type { FollowingPage } from "@/following/types";
import { usePrivateFollowing } from "./use-private-following";

export function FollowingOverview() {
  const query = useSearchParams();
  const page = Number(query.get("page") ?? 1);
  const current = Number.isSafeInteger(page) && page > 0 ? page : 1;
  return <FollowingList key={current} current={current} />;
}

function FollowingList({ current }: { current: number }) {
  const t = useTranslations("Following");
  const exploreT = useTranslations("Explore");
  const locale = useLocale();
  const router = useRouter();
  const resource = usePrivateFollowing<FollowingPage>(
    `/api/following?page=${current}`,
  );
  const { data, error, pending, loading } = resource;
  const pages = data
    ? [...new Set([1, data.page - 1, data.page, data.page + 1, data.pages])]
        .filter((page) => page >= 1 && page <= data.pages)
        .sort((a, b) => a - b)
    : [];
  const boundary = (disabled: boolean, extraClassName?: string) => ({
    "aria-disabled": disabled || undefined,
    tabIndex: disabled ? -1 : undefined,
    className: cn(extraClassName, disabled && "pointer-events-none opacity-50"),
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (disabled) event.preventDefault();
    },
  });
  useEffect(() => {
    if (data && data.page !== current)
      router.replace(`/following?page=${data.page}`);
  }, [data, current, router]);
  async function remove(id: string) {
    if (await resource.put(`/api/users/${id}/follow`, { following: false }))
      resource.reload();
  }
  return (
    <section
      aria-label={t("title")}
      aria-busy={loading || pending}
      className="space-y-5"
    >
      <p className="max-w-prose text-pretty text-muted-foreground">
        {t("description")}{" "}
        <Link
          href="/settings"
          className="underline underline-offset-4 transition-colors duration-200 hover:text-foreground"
        >
          {t("settings")}
        </Link>
      </p>
      {data?.emailConfirmed === false && (
        <p className="max-w-prose text-sm text-pretty text-muted-foreground">
          {t("confirmation")}
        </p>
      )}
      {error && (
        <Alert variant="destructive">
          <WarningCircleIcon aria-hidden="true" />
          <AlertDescription className="space-y-2">
            <p>{t(error)}</p>
            {error !== "unauthorized" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="max-sm:min-h-11"
                disabled={pending}
                onClick={resource.reload}
              >
                {t("retry")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}
      {loading && (
        <div
          role="status"
          className="divide-y divide-border rounded-xl border border-border/60 bg-card shadow-xs"
        >
          <span className="sr-only">{t("loading")}</span>
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Skeleton className="size-8 shrink-0 rounded-full" />
                <Skeleton className="h-5 w-40" />
              </div>
              <Skeleton className="h-9 w-24" />
            </div>
          ))}
        </div>
      )}
      {data && (
        <>
          {data.items.length ? (
            <ul
              aria-label={t("title")}
              className="divide-y divide-border rounded-xl border border-border/60 bg-card shadow-xs"
            >
              {data.items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center gap-3 p-4 transition-colors duration-200 hover:bg-muted/40"
                >
                  <Avatar aria-hidden="true">
                    {item.avatarUrl && (
                      <AvatarImage
                        src={item.avatarUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <AvatarFallback>
                      {item.active
                        ? Array.from(item.displayName ?? "")[0]
                        : "?"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1 break-words">
                    {item.collectionUrl ? (
                      <Link
                        href={item.collectionUrl}
                        prefetch={false}
                        className="font-medium text-foreground underline underline-offset-4 transition-colors duration-200 hover:text-primary"
                      >
                        {item.displayName}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">
                        {t("inactive")}
                      </span>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    className="max-sm:min-h-11"
                    disabled={pending || loading}
                    onClick={() => void remove(item.id)}
                  >
                    <UserMinusIcon aria-hidden="true" weight="regular" />
                    {t(pending ? "pending" : "unfollow")}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border/80 bg-muted/20 px-6 py-10 text-center">
              <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <UsersIcon
                  className="size-5"
                  weight="regular"
                  aria-hidden="true"
                />
              </span>
              <p className="max-w-sm text-sm text-pretty text-muted-foreground">
                {t("empty")}
              </p>
              <Link
                href="/tracks"
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: "max-sm:min-h-11",
                })}
              >
                {exploreT("title")}
              </Link>
            </div>
          )}
          {data.pages > 1 && (
            <Pagination aria-label={t("pagination")}>
              <PaginationContent className="flex-wrap justify-center">
                <PaginationItem>
                  <PaginationPrevious
                    text={t("previous")}
                    href={`/following?page=${Math.max(1, data.page - 1)}`}
                    prefetch={false}
                    {...boundary(
                      pending || loading || data.page <= 1,
                      "max-sm:min-h-11",
                    )}
                  />
                </PaginationItem>
                {pages.map((page, index) => (
                  <Fragment key={page}>
                    {index > 0 && page > pages[index - 1] + 1 && (
                      <PaginationItem>
                        <PaginationEllipsis />
                      </PaginationItem>
                    )}
                    <PaginationItem>
                      <PaginationLink
                        href={`/following?page=${page}`}
                        isActive={page === data.page}
                        aria-label={t("page", {
                          page: new Intl.NumberFormat(locale).format(page),
                          pages: new Intl.NumberFormat(locale).format(
                            data.pages,
                          ),
                        })}
                        prefetch={false}
                        {...boundary(pending || loading, "max-sm:size-11")}
                      >
                        {new Intl.NumberFormat(locale).format(page)}
                      </PaginationLink>
                    </PaginationItem>
                  </Fragment>
                ))}
                <PaginationItem>
                  <PaginationNext
                    text={t("next")}
                    href={`/following?page=${Math.min(data.pages, data.page + 1)}`}
                    prefetch={false}
                    {...boundary(
                      pending || loading || data.page >= data.pages,
                      "max-sm:min-h-11",
                    )}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          )}
          <span role="status" className="sr-only">
            {t("page", {
              page: new Intl.NumberFormat(locale).format(data.page),
              pages: new Intl.NumberFormat(locale).format(data.pages),
            })}
          </span>
        </>
      )}
    </section>
  );
}
