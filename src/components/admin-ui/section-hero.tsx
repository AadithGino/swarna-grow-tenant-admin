import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/src/components/common/page-parts";

/**
 * Section overview header (Enrollments, Online store, Digital gold…): the standard page header
 * with a strip of summary numbers under it. Same look as every other page header.
 */
export function SectionHero({
  icon,
  eyebrow,
  title,
  description,
  status,
  actions,
  children,
  className,
}: {
  icon?: LucideIcon;
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  /** Small live/paused pill next to the title. */
  status?: ReactNode;
  actions?: ReactNode;
  /** Usually a row of <HeroStat/>. */
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-4", className)}>
      <PageHeader icon={icon} eyebrow={eyebrow} title={title} description={description} status={status} actions={actions} />
      {children ? (
        <div data-tour="section-stats" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line shadow-[0_1px_2px_rgb(67_15_25/4%)] max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))]">
          {children}
        </div>
      ) : null}
    </section>
  );
}

export function HeroStat({
  label,
  value,
  detail,
  trend,
  href,
  onClick,
  active,
  loading,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  trend?: number | null;
  href?: string;
  /** Makes the stat a filter toggle (e.g. switch the list's quick view). */
  onClick?: () => void;
  /** Highlights the stat when its filter is applied. */
  active?: boolean;
  loading?: boolean;
}) {
  const body = (
    <>
      <p className="text-[0.78rem] font-medium text-[#8a7579]">{label}</p>
      <div className="mt-1 flex items-baseline gap-2">
        {loading ? (
          <span className="h-7 w-20 animate-pulse rounded-md bg-[#eadfdb]" />
        ) : (
          <span className="truncate text-[1.25rem] font-extrabold tabular-nums tracking-tight text-ink sm:text-[1.4rem]">
            {value}
          </span>
        )}
        {trend != null && !loading ? (
          <span
            className={cn(
              "inline-flex items-center text-xs font-bold tabular-nums",
              trend >= 0 ? "text-emerald-700" : "text-rose-700",
            )}
          >
            {trend >= 0 ? <ArrowUpRight className="size-3" aria-hidden /> : <ArrowDownRight className="size-3" aria-hidden />}
            {Math.abs(Math.round(trend * 10) / 10)}%
          </span>
        ) : null}
      </div>
      {detail ? <p className="mt-0.5 truncate text-xs text-[#9a8d90]">{detail}</p> : null}
    </>
  );
  const cls = cn(
    "block min-w-0 bg-white px-4 py-3.5 text-left sm:px-5 sm:py-4",
    active && "shadow-[inset_0_-3px_0_var(--wine)]",
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={cn(
          cls,
          "w-full transition-colors hover:bg-surface-soft focus-visible:bg-surface-soft focus-visible:outline-none",
        )}
      >
        {body}
      </button>
    );
  }
  if (href) {
    return (
      <Link
        href={href}
        className={cn(
          cls,
          "transition-colors hover:bg-surface-soft focus-visible:bg-surface-soft focus-visible:outline-none",
        )}
      >
        {body}
      </Link>
    );
  }
  return <div className={cls}>{body}</div>;
}

/** Pill shown beside the hero title: Live / Paused / Not live. */
export function HeroStatusPill({ tone, children }: { tone: "live" | "paused" | "off"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold",
        tone === "live" && "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200",
        tone === "paused" && "bg-amber-50 text-amber-900 ring-1 ring-amber-200",
        tone === "off" && "bg-[#f4eeeb] text-[#6f5c60] ring-1 ring-[#e3d5d0]",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full",
          tone === "live" && "animate-pulse bg-emerald-500",
          tone === "paused" && "bg-amber-500",
          tone === "off" && "bg-[#a2969a]",
        )}
      />
      {children}
    </span>
  );
}

/** Secondary action on the light hero. */
export const heroButtonClass =
  "inline-flex h-10 items-center gap-2 rounded-xl border border-[#e3d5d0] bg-white px-4 text-sm font-semibold text-[#28161a] transition-colors hover:border-[#d9b6c0] hover:bg-[#fff6f8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wine)]/35";

export const heroPrimaryButtonClass =
  "inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--wine)] px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[var(--wine-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wine)]/40";
