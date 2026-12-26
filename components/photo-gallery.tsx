"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { HandSwipeLeftIcon } from "@phosphor-icons/react/dist/csr/HandSwipeLeft";
import { cn } from "cn";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselPrevious,
  CarouselNext,
} from "./ui/carousel";
import type { PhotoDraft } from "./photo-picker";
export function PhotoGallery({
  trackId,
  photos,
}: {
  trackId: string;
  photos: PhotoDraft[];
}) {
  const t = useTranslations("Photos");
  const headingId = useId();
  const [selected, setSelected] = useState<number | null>(null);
  const [api, setApi] = useState<CarouselApi>();
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    if (!api) return;
    const update = () => setCurrent(api.selectedScrollSnap());
    api.on("select", update);
    return () => {
      api.off("select", update);
    };
  }, [api]);
  if (!photos.length) return null;
  const src = (id: string, size: string, format: string) =>
    `/api/tracks/${trackId}/photos/${id}?size=${size}&format=${format}`;
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2
        id={headingId}
        className="text-xl font-semibold tracking-tight text-balance"
      >
        {t("title")}
      </h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {(() => {
          const visible = photos.slice(0, 5);
          return visible.map((photo, i) => {
            const featured =
              i === 0 && visible.length >= 3 && visible.length % 2 === 1;
            return (
              <button
                key={photo.id}
                type="button"
                className={cn(
                  "group relative min-h-32 overflow-hidden rounded-lg transition-transform duration-200 ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  featured && "col-span-2 min-h-44 sm:col-span-1 sm:min-h-32",
                )}
                onClick={() => {
                  setCurrent(i);
                  setSelected(i);
                }}
                aria-label={`${t("title")} ${i + 1} / ${photos.length}`}
              >
                <img
                  className={cn(
                    "w-full object-cover transition-transform duration-300 ease-out group-hover:scale-105",
                    featured ? "h-44 sm:h-32" : "h-32",
                  )}
                  src={src(photo.id, "thumbnail", "webp")}
                  alt={photo.caption}
                />
                {i === 4 && photos.length > 5 && (
                  <span className="absolute inset-0 grid place-items-center bg-[rgb(var(--shadow-color)/0.78)] text-2xl font-semibold text-(--brand-white) tabular-nums backdrop-blur-[2px] transition-colors duration-200 ease-out group-hover:bg-[rgb(var(--shadow-color)/0.68)]">
                    +{photos.length - 5}
                  </span>
                )}
              </button>
            );
          });
        })()}
      </div>
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent
          className="flex h-dvh max-h-dvh w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none px-0 pt-16 pb-4 sm:max-w-none sm:px-0 sm:pt-16 sm:pb-4"
          closeButtonProps={{ "aria-label": t("close") }}
          onKeyDown={(event) => {
            if (event.defaultPrevented) return;
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              api?.scrollPrev();
            } else if (event.key === "ArrowRight") {
              event.preventDefault();
              api?.scrollNext();
            }
          }}
        >
          <DialogTitle className="sr-only">{t("title")}</DialogTitle>
          <DialogDescription className="sr-only">
            {photos.length} {t("title")}
          </DialogDescription>
          {selected !== null && (
            <Carousel
              setApi={setApi}
              opts={{ startIndex: selected, loop: false }}
              className="flex min-h-0 min-w-0 flex-1 flex-col [&>[data-slot=carousel-content]]:min-h-0 [&>[data-slot=carousel-content]]:flex-1"
            >
              <CarouselContent className="h-full">
                {photos.map((photo, i) => (
                  <CarouselItem
                    key={photo.id}
                    className="h-full"
                    inert={i !== current}
                    aria-hidden={i !== current}
                  >
                    {Math.abs(i - current) <= 1 && (
                      <PhotoSlide
                        photo={photo}
                        index={i}
                        total={photos.length}
                        fallbackAlt={`${t("title")} ${i + 1} / ${photos.length}`}
                        src={src}
                      />
                    )}
                  </CarouselItem>
                ))}
              </CarouselContent>
              <CarouselPrevious
                size="icon"
                aria-label={t("previous")}
                className="left-4 hidden size-11 sm:inline-flex"
              />
              <CarouselNext
                size="icon"
                aria-label={t("next")}
                className="right-4 hidden size-11 sm:inline-flex"
              />
              {photos.length > 1 && (
                <p className="mt-4 flex shrink-0 items-center justify-center gap-2 px-4 text-sm text-muted-foreground sm:hidden">
                  <HandSwipeLeftIcon
                    aria-hidden="true"
                    className="size-5 shrink-0"
                  />
                  {t("swipe")}
                </p>
              )}
            </Carousel>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
function PhotoSlide({
  photo,
  index,
  total,
  fallbackAlt,
  src,
}: {
  photo: PhotoDraft;
  index: number;
  total: number;
  fallbackAlt: string;
  src: (id: string, size: string, format: string) => string;
}) {
  return (
    <figure className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-3">
      <picture className="block min-h-0">
        <source type="image/avif" srcSet={src(photo.id, "large", "avif")} />
        <source type="image/webp" srcSet={src(photo.id, "large", "webp")} />
        <img
          loading="lazy"
          src={src(photo.id, "large", "jpeg")}
          alt={photo.caption || fallbackAlt}
          className="block h-full w-full object-contain"
        />
      </picture>
      <figcaption className="mx-auto max-w-[65ch] px-4 text-center text-sm whitespace-pre-wrap">
        {photo.caption && (
          <span className="block max-h-[20dvh] overflow-y-auto text-pretty text-foreground wrap-anywhere">
            {photo.caption}
          </span>
        )}
        <span className="mt-1 block text-xs font-medium text-muted-foreground tabular-nums">
          {index + 1} / {total}
        </span>
      </figcaption>
    </figure>
  );
}
