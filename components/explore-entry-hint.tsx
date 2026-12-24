"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Link } from "@/i18n/navigation";

/** Hover/focus names on desktop; tap to reveal them on touch screens. */
export function ExploreEntryHint({
  label,
  href,
  size = "sm",
  children,
}: {
  label: string;
  href?: string;
  size?: "sm" | "lg";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={150}
        closeDelay={100}
        onKeyUp={(event) => {
          // Open for keyboard navigation, without reopening on restored focus.
          if (event.key === "Tab") setOpen(true);
        }}
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={
              size === "lg"
                ? "size-14 shrink-0 rounded-xl bg-muted p-0 text-foreground"
                : "size-8 shrink-0 rounded-full p-0 max-sm:min-h-11 max-sm:min-w-11"
            }
            aria-label={label}
          />
        }
      >
        {children}
      </PopoverTrigger>
      <PopoverContent
        side="top"
        sideOffset={6}
        initialFocus={false}
        aria-label={label}
        className="w-auto max-w-[calc(100vw-2rem)] px-3 py-2 text-sm"
      >
        {href ? (
          <Link
            href={href}
            prefetch={false}
            className="break-words underline underline-offset-4"
          >
            {label}
          </Link>
        ) : (
          label
        )}
      </PopoverContent>
    </Popover>
  );
}
