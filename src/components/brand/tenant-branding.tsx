"use client";

/* eslint-disable @next/next/no-img-element -- the shop's own logo, a signed storage link */
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/src/components/brand/brand-mark";
import { applyTenantTheme, brandInitials, buildTenantTheme } from "@/src/lib/tenant-theme";
import { useGetBrandingThemeQuery } from "@/src/store/api/admin-api";
import type { TenantBrandingTheme } from "@/src/types/usage-reports";

type ActiveBranding = Extract<TenantBrandingTheme, { enabled: true }>;

const TenantBrandingContext = createContext<ActiveBranding | null>(null);

/** The jeweller's branding when the platform has turned custom branding on; null otherwise. */
export function useActiveTenantBranding() {
  return useContext(TenantBrandingContext);
}

function setFavicon(href: string | null) {
  const links = Array.from(document.querySelectorAll<HTMLLinkElement>("link[rel~='icon']"));
  const saved = links.map((link) => [link, link.href] as const);
  if (href) for (const link of links) link.href = href;
  return () => {
    for (const [link, original] of saved) link.href = original;
  };
}

/**
 * Wraps the jeweller admin. When custom branding is on it applies the shop's colours to the whole
 * page, swaps the tab title and icon, and gives `TenantBrandMark` the logo and name. Leaving the
 * admin (or the platform turning it off) puts the Swarna Grow look back.
 */
export function TenantBrandingProvider({ children }: { children: React.ReactNode }) {
  const query = useGetBrandingThemeQuery();
  const theme = query.data?.enabled ? query.data : null;
  const vars = useMemo(() => (theme ? buildTenantTheme(theme.primaryColor, theme.accentColor) : null), [theme]);

  useEffect(() => {
    if (!vars) return undefined;
    return applyTenantTheme(vars);
  }, [vars]);

  useEffect(() => {
    if (!theme) return undefined;
    const originalTitle = document.title;
    const name = theme.displayName?.trim() || "Admin";
    document.title = `${name} · Admin`;
    const restoreIcon = setFavicon(theme.logoUrl);
    return () => {
      document.title = originalTitle;
      restoreIcon();
    };
  }, [theme]);

  return <TenantBrandingContext.Provider value={theme}>{children}</TenantBrandingContext.Provider>;
}

function ShopLogo({
  branding,
  size,
  wordmark,
  onRatio,
}: {
  branding: ActiveBranding;
  size: number;
  wordmark: boolean;
  onRatio: (ratio: number) => void;
}) {
  const [broken, setBroken] = useState(false);
  if (branding.logoUrl && !broken) {
    const img = (
      <img
        src={branding.logoUrl}
        alt={branding.displayName ?? "Shop logo"}
        className="max-h-full max-w-full object-contain object-left"
        onLoad={(event) => {
          const { naturalWidth, naturalHeight } = event.currentTarget;
          if (naturalHeight > 0) onRatio(naturalWidth / naturalHeight);
        }}
        onError={() => setBroken(true)}
      />
    );
    if (wordmark) {
      return <span className="flex h-12 w-[12.5rem] items-center overflow-hidden">{img}</span>;
    }
    return (
      <span
        className="flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-[0_6px_16px_-10px_rgba(0,0,0,0.5)]"
        style={{ width: size, height: size }}
      >
        {img}
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-xl bg-[var(--side-active)] text-[0.95rem] font-black tracking-wide text-[var(--side-active-ink)]"
      style={{ width: size, height: size }}
    >
      {brandInitials(branding.displayName)}
    </span>
  );
}

/** Sidebar brand: the shop's logo and name when custom branding is on, Swarna Grow otherwise. */
export function TenantBrandMark({ compact = false, className }: { compact?: boolean; className?: string }) {
  const branding = useActiveTenantBranding();
  const [ratio, setRatio] = useState<number | null>(null);
  if (!branding) return <BrandMark compact={compact} className={className} />;
  const name = branding.displayName?.trim() || "Admin";
  const wordmark = !compact && ratio != null && ratio > 1.7;
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)} title={name}>
      <ShopLogo branding={branding} size={40} wordmark={wordmark} onRatio={setRatio} />
      {!compact && !wordmark && (
        <div className="min-w-0">
          <div className="truncate text-[0.98rem] font-extrabold leading-tight text-white">{name}</div>
          <div className="mt-0.5 text-[0.66rem] font-semibold uppercase tracking-[0.18em] text-[var(--side-gold-muted)]">
            Admin
          </div>
        </div>
      )}
    </div>
  );
}

/** Name to use in place of "Swarna Grow" in jeweller-facing text. */
export function useAdminProductName() {
  const branding = useActiveTenantBranding();
  return branding?.displayName?.trim() || "Swarna Grow";
}
