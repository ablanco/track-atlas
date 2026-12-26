"use client";

import { useEffect, useState, type ReactNode } from "react";
import { FunnelIcon } from "@phosphor-icons/react/dist/csr/Funnel";
import { XIcon } from "@phosphor-icons/react/dist/csr/X";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

export function ExploreFilterDrawer({
  children,
  disabled,
  active,
}: {
  children: ReactNode;
  disabled: boolean;
  active: boolean;
}) {
  const t = useTranslations("Explore");
  const auth = useTranslations("Auth");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  return (
    <Drawer
      open={open}
      onOpenChange={setOpen}
      swipeDirection="down"
      showSwipeHandle
    >
      <DrawerTrigger
        render={
          <Button
            type="button"
            variant={active ? "secondary" : "outline"}
            disabled={disabled}
            className="shrink-0 max-sm:min-h-11 lg:hidden"
          />
        }
      >
        <FunnelIcon aria-hidden="true" />
        {t("filters")}
        {active && (
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-current"
          />
        )}
      </DrawerTrigger>
      <DrawerContent
        aria-describedby={undefined}
        className="[--drawer-content-max-height:90dvh]"
      >
        <div className="flex shrink-0 items-center justify-between px-5 py-3">
          <DrawerTitle className="text-lg">{t("filters")}</DrawerTitle>
          <DrawerClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="min-h-11 min-w-11"
              />
            }
            aria-label={auth("close")}
          >
            <XIcon aria-hidden="true" />
          </DrawerClose>
        </div>
        <div className="grid gap-6 overflow-y-auto overscroll-contain px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
