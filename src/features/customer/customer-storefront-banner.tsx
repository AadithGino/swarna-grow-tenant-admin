"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { EcommerceCatalogImage } from "@/src/features/ecommerce/ecommerce-catalog-image";

export type StorefrontSlide = {
  id: string;
  title: string;
  subtitle?: string | null;
  kicker?: string | null;
  imageUploadId?: string | null;
  imageUrl?: string | null;
  href?: string | null;
};

/** Designed campaign artwork. The image carries the message, so nothing is painted on top of it. */
export function StorefrontBannerCarousel({
  slides,
  label = "Store highlights",
}: {
  slides: StorefrontSlide[];
  label?: string;
}) {
  const visible = slides.filter((slide) => slide.title && (slide.imageUploadId || slide.imageUrl));
  const [index, setIndex] = useState(0);
  if (!visible.length) return null;
  const current = Math.min(index, visible.length - 1);

  return (
    <section aria-label={label} className="relative">
      <div
        className="customer-scroll-row flex snap-x snap-mandatory gap-3 overflow-x-auto"
        onScroll={(e) => {
          const el = e.currentTarget;
          const slide = el.firstElementChild as HTMLElement | null;
          const width = slide ? slide.offsetWidth + 12 : el.clientWidth;
          setIndex(Math.round(el.scrollLeft / Math.max(width, 1)));
        }}
      >
        {visible.map((slide) => {
          const card = (
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[1.35rem] bg-[#0b0b0b]">
              <EcommerceCatalogImage
                uploadId={slide.imageUploadId}
                viewUrl={slide.imageUrl ?? undefined}
                channel="customer"
                alt={slide.title}
                fill
                className="object-cover object-center"
              />
            </div>
          );
          const slideClass = "block w-full shrink-0 grow-0 basis-full snap-start";
          return slide.href ? (
            <Link key={slide.id} href={slide.href} aria-label={slide.title} className={slideClass}>
              {card}
            </Link>
          ) : (
            <div key={slide.id} className={slideClass}>
              {card}
            </div>
          );
        })}
      </div>
      {visible.length > 1 ? (
        <div className="pointer-events-none absolute bottom-4 right-4 flex gap-1.5">
          {visible.map((slide, i) => (
            <i
              key={slide.id}
              className={cn("block h-1.5 rounded-full", i === current ? "w-4" : "w-1.5 bg-white/40")}
              style={i === current ? { background: "var(--customer-accent, #d4af37)" } : undefined}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
