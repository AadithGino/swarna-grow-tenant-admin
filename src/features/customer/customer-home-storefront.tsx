"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { useInfiniteScroll } from "@/src/hooks/use-infinite-scroll";
import { PageSkeleton } from "@/src/components/common/query-state";
import { CkBadge, CkCard, CkSection } from "@/src/components/customer/customer-kit";
import { EcommerceCatalogImage } from "@/src/features/ecommerce/ecommerce-catalog-image";
import { StorefrontBannerCarousel, type StorefrontSlide } from "@/src/features/customer/customer-storefront-banner";
import type { CustomerPromoBanner } from "@/src/features/customer/customer-promo-banners";
import {
  catalogueRates,
  storefrontRateCells,
  formatShopInr,
  productMeta,
  productOfferLabel,
  productPricePaise,
  productStock,
  ShopMetalRateStrip,
} from "@/src/features/customer/customer-shop-ui";
import { customerBannerQueryOptions, useCustomerBannerScheduleRefetch } from "@/src/lib/customer-banner-refresh";
import { customerBannerHref } from "@/src/lib/customer-banner-routing";
import { customerPath } from "@/src/lib/customer-tenant";
import {
  useGetCustomerHomeRatesQuery,
  useGetHomeBannersQuery,
  useGetShopCategoriesQuery,
  useGetShopProductsQuery,
  useLazyGetShopProductsQuery,
} from "@/src/store/api/customer-api";

type CategoryRow = { id: string; name: string; imageUploadId?: string | null; imageUrl?: string | null };

function PieceCard({ product, tenantSlug }: { product: Record<string, unknown>; tenantSlug: string }) {
  const stock = productStock(product);
  const offer = productOfferLabel(product);
  const price = productPricePaise(product);
  const images = (product.imageUploadIds as string[] | undefined) ?? [];
  const meta = productMeta(product);
  return (
    <Link href={customerPath(tenantSlug, "shop", String(product.slug ?? product.id))} className="block min-w-0">
      <CkCard className="overflow-hidden">
        <span className={cn("relative block aspect-square bg-[#111]", stock.tone === "out" && "opacity-75 grayscale-[.3]")}>
          {images[0] ? <EcommerceCatalogImage uploadId={images[0]} channel="customer" alt="" fill className="object-cover" /> : null}
          {offer ? (
            <CkBadge tone="brand" className="absolute left-2 top-2 bg-white/95">
              {offer}
            </CkBadge>
          ) : product.featured ? (
            <CkBadge tone="gold" className="absolute left-2 top-2">
              Featured
            </CkBadge>
          ) : null}
          <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-white/90 text-[var(--ck-ink-2)]">
            <Heart className="size-3.5" />
          </span>
        </span>
        <span className="block px-2.5 pb-3 pt-2.5">
          {meta ? <span className="block truncate text-[0.68rem] text-[var(--ck-muted)]">{meta}</span> : null}
          <span className="mt-0.5 block truncate text-[0.85rem] font-semibold text-[var(--ck-ink)]">{String(product.name)}</span>
          <span className="mt-1.5 flex items-center justify-between gap-1">
            <span className="text-[0.95rem] font-bold tabular-nums text-[var(--ck-ink)]">{price != null ? formatShopInr(price) : "Price on request"}</span>
            {stock.label ? (
              <span className={cn("truncate text-[0.62rem]", stock.tone === "out" ? "text-[var(--ck-bad)]" : "text-[var(--ck-muted)]")}>{stock.label}</span>
            ) : null}
          </span>
        </span>
      </CkCard>
    </Link>
  );
}

function CategoryRail({ tenantSlug, category }: { tenantSlug: string; category: CategoryRow }) {
  const products = useGetShopProductsQuery({ categoryId: category.id, limit: 8, sort: "newest" });
  const items = products.data?.items ?? [];
  if (!products.isLoading && !items.length) return null;
  return (
    <CkSection title={category.name} href={`${customerPath(tenantSlug, "shop")}?categoryId=${encodeURIComponent(category.id)}`} linkLabel="See all">
      {products.isLoading && !items.length ? (
        <PageSkeleton cards={1} />
      ) : (
        <div className="customer-scroll-row flex gap-3 overflow-x-auto pb-1">
          {items.map((product) => (
            <div key={String(product.id)} className="w-[10.5rem] shrink-0">
              <PieceCard product={product} tenantSlug={tenantSlug} />
            </div>
          ))}
        </div>
      )}
    </CkSection>
  );
}

function CollectionFeed({ tenantSlug }: { tenantSlug: string }) {
  const products = useGetShopProductsQuery({ limit: 8, sort: "newest" });
  const [fetchMore, fetchMoreState] = useLazyGetShopProductsQuery();
  const [extra, setExtra] = useState<{ tail: Record<string, unknown>[]; cursor: string | null | undefined }>({
    tail: [],
    cursor: undefined,
  });
  const firstPage = products.data?.items ?? [];
  const cursor = extra.cursor === undefined ? (products.data?.meta?.nextCursor as string | null | undefined) : extra.cursor;
  const items = [...firstPage, ...extra.tail];

  async function loadMore() {
    if (!cursor || fetchMoreState.isFetching) return;
    try {
      const data = await fetchMore({ limit: 8, cursor, sort: "newest" }).unwrap();
      setExtra((prev) => {
        const seen = new Set([...firstPage, ...prev.tail].map((row) => String(row.id)));
        return {
          tail: [...prev.tail, ...(data.items ?? []).filter((row) => !seen.has(String(row.id)))],
          cursor: (data.meta?.nextCursor as string | null) ?? null,
        };
      });
    } catch {
      setExtra((prev) => ({ ...prev, cursor: null }));
    }
  }

  const sentinelRef = useInfiniteScroll(() => {
    void loadMore();
  }, Boolean(cursor) && !fetchMoreState.isFetching && !products.isLoading);

  if (products.isLoading && !items.length) return <PageSkeleton cards={2} />;
  if (!items.length) return null;

  return (
    <CkSection title="All jewellery">
      <div className="grid grid-cols-2 gap-2.5">
        {items.map((product) => (
          <PieceCard key={String(product.id)} product={product} tenantSlug={tenantSlug} />
        ))}
      </div>
      <div ref={sentinelRef} className="h-8" />
      {fetchMoreState.isFetching ? <p className="pb-2 text-center text-xs text-[var(--ck-muted)]">Loading more pieces…</p> : null}
    </CkSection>
  );
}

export function CustomerHomeStorefront({ tenantSlug, tenantName }: { tenantSlug: string; tenantName: string }) {
  const categories = useGetShopCategoriesQuery();
  const featured = useGetShopProductsQuery({ featured: true, limit: 6 }, { pollingInterval: 60_000 });
  const sample = useGetShopProductsQuery({ limit: 12, sort: "newest" }, { pollingInterval: 60_000 });
  const bannersQuery = useGetHomeBannersQuery(undefined, {
    ...customerBannerQueryOptions([], null),
    pollingInterval: 60_000,
  });
  useCustomerBannerScheduleRefetch(
    (bannersQuery.data?.items ?? []) as { startsAt?: string | null; endsAt?: string | null }[],
    bannersQuery.refetch,
    bannersQuery.data?.meta,
  );

  const categoryRows = ((categories.data?.items ?? []) as CategoryRow[]).filter((row) => row.id && row.name);
  const featuredItems = featured.data?.items ?? [];
  const sampleItems = sample.data?.items ?? [];
  const homeRates = useGetCustomerHomeRatesQuery(undefined, { pollingInterval: 60_000 });
  const rates = homeRates.data ? storefrontRateCells(homeRates.data) : catalogueRates([...featuredItems, ...sampleItems]);

  const slides = useMemo(() => {
    const cms = ((bannersQuery.data?.items ?? []) as CustomerPromoBanner[])
      .filter((banner) => banner.title && (banner.imageUploadId || banner.imageUrl))
      .map((banner): StorefrontSlide => ({
        id: banner.id,
        title: banner.title,
        subtitle: banner.subtitle,
        kicker: tenantName,
        imageUploadId: banner.imageUploadId,
        imageUrl: banner.imageUrl,
        href: customerBannerHref(tenantSlug, banner.destination ?? { type: "NONE" }, { shopAvailable: true }),
      }));
    if (cms.length) return cms;

    const fromCategories = categoryRows
      .map((category): StorefrontSlide | null => {
        const match = sampleItems.find((product) => String(product.categoryId ?? "") === category.id);
        const imageUploadId = category.imageUploadId || ((match?.imageUploadIds as string[] | undefined) ?? [])[0];
        if (!imageUploadId && !category.imageUrl) return null;
        return {
          id: `cat-${category.id}`,
          title: category.name,
          subtitle: "Shop the collection",
          kicker: tenantName,
          imageUploadId,
          imageUrl: category.imageUrl,
          href: `${customerPath(tenantSlug, "shop")}?categoryId=${encodeURIComponent(category.id)}`,
        };
      })
      .filter((slide): slide is StorefrontSlide => Boolean(slide));
    if (fromCategories.length) return fromCategories;

    return sampleItems.slice(0, 4).flatMap((product) => {
      const imageUploadId = ((product.imageUploadIds as string[] | undefined) ?? [])[0];
      if (!imageUploadId) return [];
      return [{
        id: String(product.id),
        title: String(product.name),
        subtitle: productMeta(product) || "Today's gold rate",
        kicker: tenantName,
        imageUploadId,
        href: customerPath(tenantSlug, "shop", String(product.slug ?? product.id)),
      }];
    });
  }, [bannersQuery.data?.items, categoryRows, sampleItems, tenantName, tenantSlug]);

  const loading = categories.isLoading && featured.isLoading && sample.isLoading;

  return (
    <div className="mt-4 space-y-1">
      <ShopMetalRateStrip rates={rates} />
      <div className={rates.length ? "mt-3" : undefined}>
        {bannersQuery.isLoading && !slides.length ? (
          <div className="h-[16.5rem] animate-pulse rounded-[1.35rem] bg-[#111]/10" />
        ) : (
          <StorefrontBannerCarousel slides={slides} />
        )}
      </div>

      {categoryRows.length ? (
        <CkSection title="Shop by category" href={customerPath(tenantSlug, "shop")} linkLabel="Shop">
          <div className="grid grid-cols-4 gap-2">
            {categoryRows.map((category) => (
              <Link
                key={category.id}
                href={`${customerPath(tenantSlug, "shop")}?categoryId=${encodeURIComponent(category.id)}`}
                className="min-w-0 text-center"
              >
                <span className="relative mx-auto block aspect-square w-full max-w-[4.5rem] overflow-hidden rounded-full border border-[var(--ck-line)] bg-[#111]">
                  {category.imageUploadId || category.imageUrl ? (
                    <EcommerceCatalogImage uploadId={category.imageUploadId} viewUrl={category.imageUrl ?? undefined} channel="customer" alt="" fill className="object-cover" />
                  ) : null}
                </span>
                <span className="mt-1.5 block truncate text-[0.72rem] font-medium text-[var(--ck-ink-2)]">{category.name}</span>
              </Link>
            ))}
          </div>
        </CkSection>
      ) : null}

      {featuredItems.length ? (
        <CkSection title="Featured for you" href={customerPath(tenantSlug, "shop")} linkLabel="See all">
          <div className="grid grid-cols-2 gap-2.5">
            {featuredItems.map((product) => (
              <PieceCard key={String(product.id)} product={product} tenantSlug={tenantSlug} />
            ))}
          </div>
        </CkSection>
      ) : null}

      {categoryRows.map((category) => (
        <CategoryRail key={category.id} tenantSlug={tenantSlug} category={category} />
      ))}

      <CollectionFeed tenantSlug={tenantSlug} />

      {!loading && !featuredItems.length && !sampleItems.length && !categoryRows.length ? (
        <Link href={customerPath(tenantSlug, "shop")} className="mt-4 flex items-center gap-3 rounded-[1.15rem] border border-[var(--ck-line)] bg-white p-3.5">
          <span className="min-w-0 flex-1 text-[0.92rem] font-semibold text-[var(--ck-ink)]">Browse the collection</span>
          <ChevronRight className="size-4 text-[#ad9fa2]" />
        </Link>
      ) : null}
    </div>
  );
}
