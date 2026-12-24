"use client";
import { Suspense, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { CompassIcon } from "@phosphor-icons/react/dist/csr/Compass";
import { Link, usePathname } from "@/i18n/navigation";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu";
import { BrandMark } from "./brand-mark";
import styles from "./site-header.module.css";

function ExploreNavLink({ active }: { active: boolean }) {
  const nav = useTranslations("Navigation");
  return (
    <NavigationMenuLink
      active={active}
      aria-current={active ? "page" : undefined}
      render={<Link href="/tracks" />}
      className={styles.topLink}
    >
      <CompassIcon aria-hidden="true" className="size-4 shrink-0" />
      <span className="sr-only sm:not-sr-only">{nav("explore")}</span>
    </NavigationMenuLink>
  );
}

function ActiveExploreNavLink() {
  const pathname = usePathname();
  const isExplore =
    (pathname === "/tracks" || pathname.startsWith("/tracks/")) &&
    pathname !== "/tracks/upload" &&
    !pathname.startsWith("/tracks/upload/");
  return <ExploreNavLink active={isExplore} />;
}

export function SiteHeader({ children }: { children: ReactNode }) {
  const nav = useTranslations("Navigation");
  return (
    <header className={styles.header}>
      <Link
        href="/"
        aria-label={nav("home")}
        className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-xl font-extrabold tracking-tight"
      >
        <BrandMark />
        Track Atlas
      </Link>
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-2">
        <NavigationMenu aria-label={nav("menu")} className="shrink-0">
          <NavigationMenuList>
            <NavigationMenuItem>
              <Suspense fallback={<ExploreNavLink active={false} />}>
                <ActiveExploreNavLink />
              </Suspense>
            </NavigationMenuItem>
          </NavigationMenuList>
        </NavigationMenu>
        {children}
      </div>
    </header>
  );
}
