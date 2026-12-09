import Link from "next/link";
import { ArrowDownRight, ArrowLeft, ArrowUpRight, ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The one page header used on every admin page: breadcrumb/eyebrow, title, optional status and
 * meta, one line of description, and actions on the right. No icon badge, no card around it.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  back,
  icon: _icon,
  meta,
  status,
  className,
}: {
  /** Section the page lives in (shown as a small breadcrumb above the title). */
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Optional "back to list" link shown before the eyebrow. */
  back?: { href: string; label: string };
  /** Accepted for compatibility; headers no longer show an icon badge. */
  icon?: LucideIcon;
  /** Badges / short facts shown under the title (status, ids, dates). */
  meta?: React.ReactNode;
  /** Small pill beside the title (Live / Paused). */
  status?: React.ReactNode;
  className?: string;
}) {
  void _icon;
  return (
    <header
      className={cn(
        "flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        {back || eyebrow ? (
          <nav
            aria-label="Breadcrumb"
            className="mb-1.5 flex flex-wrap items-center gap-1 text-[0.8rem] font-semibold text-gold"
          >
            {eyebrow ? <span>{eyebrow}</span> : null}
            {back && eyebrow ? (
              <ChevronRight className="size-3.5 text-[#c9ad86]" aria-hidden />
            ) : null}
            {back ? (
              <Link
                href={back.href}
                className="inline-flex items-center gap-1 rounded-md text-wine hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wine/40"
              >
                {!eyebrow ? <ArrowLeft className="size-3.5" aria-hidden /> : null}
                {back.label}
              </Link>
            ) : null}
          </nav>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h1 className="min-w-0 text-[1.6rem] font-extrabold leading-tight tracking-[-0.03em] text-ink md:text-[1.85rem]">
            {title}
          </h1>
          {status}
        </div>
        {meta ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
            {meta}
          </div>
        ) : null}
        {description ? (
          <p className="mt-1.5 max-w-3xl text-[0.93rem] leading-6 text-ink-muted">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

/**
 * Row of summary numbers under a page header. Two per row on phones, a single strip from
 * tablets up. Use with <StatCard compact /> or <HeroStat />.
 */
export function StatGrid({
  children,
  className,
  columns = 4,
}: {
  children: React.ReactNode;
  className?: string;
  columns?: 2 | 3 | 4 | 5 | 6;
}) {
  const lg = {
    2: "lg:grid-cols-2",
    3: "lg:grid-cols-3",
    4: "lg:grid-cols-4",
    5: "lg:grid-cols-5",
    6: "lg:grid-cols-6",
  }[columns];
  return <div className={cn("grid grid-cols-2 gap-3 sm:gap-4", lg, className)}>{children}</div>;
}

export function Surface({
  children,
  className,
  title,
  description,
  action,
  icon: Icon,
  bodyClassName,
  ...rest
}: {
  children: React.ReactNode;
  className?: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  icon?: LucideIcon;
  bodyClassName?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, "title">) {
  return (
    <section
      {...rest}
      className={cn(
        "overflow-hidden rounded-[1.15rem] border border-[#e8dcd7] bg-white shadow-[0_1px_2px_rgb(67_15_25/4%),0_8px_24px_-18px_rgb(67_15_25/18%)]",
        className,
      )}
    >
      {(title || description || action) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#efe5e1] px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {Icon ? (
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--wine-soft)] text-[var(--wine-hover)]">
                <Icon className="size-4" aria-hidden />
              </span>
            ) : null}
            <div className="min-w-0">
              {title && (
                <h2 className="text-[0.98rem] font-bold text-[#2d191d]">
                  {title}
                </h2>
              )}
              {description && (
                <p className="mt-0.5 text-sm leading-5 text-muted-foreground">
                  {description}
                </p>
              )}
            </div>
          </div>
          {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
        </div>
      )}
      {bodyClassName ? <div className={bodyClassName}>{children}</div> : children}
    </section>
  );
}

/** Section label above detail-page tab bars (use with TabsList variant="detail"). */
export function DetailRecordTabsHeader({
  label,
  compact,
}: {
  label: string;
  compact?: boolean;
}) {
  return (
    <p
      className={cn(
        "text-[0.82rem] font-semibold text-[var(--gold)]",
        compact ? "mb-2" : "mb-3",
      )}
    >
      {label}
    </p>
  );
}

export const detailRecordTabsChromeClass =
  "border-b border-line-soft bg-surface-soft px-4 py-3 sm:px-5";

export const detailRecordTabContentClass = "p-4 sm:p-5 focus-visible:outline-none";

export type StatTone = "wine" | "gold" | "red" | "green" | "cream" | "blue";

const statToneClasses: Record<StatTone, { chip: string; bar: string }> = {
  wine: { chip: "bg-[var(--wine-tint-2)] text-[var(--wine-hover)]", bar: "from-[var(--wine-hover)]" },
  gold: { chip: "bg-[#fbf1dc] text-[#9a6200]", bar: "from-[#c99a3c]" },
  red: { chip: "bg-[#fff0f0] text-red-600", bar: "from-red-500" },
  green: { chip: "bg-emerald-50 text-emerald-700", bar: "from-emerald-500" },
  cream: { chip: "bg-[#f7ead0] text-[#815b1d]", bar: "from-[#d8b56a]" },
  blue: { chip: "bg-sky-50 text-sky-700", bar: "from-sky-500" },
};

export function StatCard({
  icon: Icon,
  label,
  value,
  detail,
  tone = "wine",
  href,
  trend,
  loading,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  tone?: StatTone;
  /** Makes the whole card a link to the related list. */
  href?: string;
  /** Change vs previous period, in percent. */
  trend?: { value: number; label?: string; positiveIsGood?: boolean } | null;
  loading?: boolean;
  className?: string;
}) {
  const toneClasses = statToneClasses[tone] ?? statToneClasses.wine;
  const up = trend ? trend.value >= 0 : false;
  const good = trend ? (trend.positiveIsGood === false ? !up : up) : false;
  const body = (
    <>
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r to-transparent opacity-0 transition-opacity group-hover:opacity-100",
          toneClasses.bar,
        )}
      />
      <div className="flex items-center gap-2.5">
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-xl sm:size-9",
            toneClasses.chip,
          )}
        >
          <Icon className="size-[1.05rem]" aria-hidden />
        </span>
        <span className="line-clamp-2 min-w-0 flex-1 text-[0.8rem] font-medium leading-4 text-ink-muted sm:text-sm sm:leading-5">
          {label}
        </span>
        {href ? (
          <ArrowUpRight
            className="size-4 shrink-0 text-[#c4b2b5] transition-colors group-hover:text-[var(--wine-hover)]"
            aria-hidden
          />
        ) : null}
      </div>
      <div className="mt-2 flex items-end gap-2 sm:mt-3">
        {loading ? (
          <span className="h-8 w-24 animate-pulse rounded-lg bg-[#f2e9e6]" />
        ) : (
          <span className="min-w-0 truncate text-[1.3rem] font-extrabold tabular-nums tracking-tight text-ink sm:text-[1.65rem]">
            {value}
          </span>
        )}
        {trend && !loading ? (
          <span
            className={cn(
              "mb-1.5 inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums",
              good ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700",
            )}
            title={trend.label}
          >
            {up ? (
              <ArrowUpRight className="size-3" aria-hidden />
            ) : (
              <ArrowDownRight className="size-3" aria-hidden />
            )}
            {Math.abs(Math.round(trend.value * 10) / 10)}%
          </span>
        ) : null}
      </div>
      {detail && (
        <div className="mt-1 line-clamp-1 text-[0.78rem] leading-5 text-ink-faint sm:line-clamp-2 sm:text-[0.84rem]">
          {detail}
        </div>
      )}
    </>
  );
  const shell = cn(
    "group relative block min-w-0 overflow-hidden rounded-xl border border-line bg-white p-3.5 shadow-[0_1px_2px_rgb(67_15_25/4%)] sm:p-5",
    href &&
      "transition-[border-color,box-shadow] hover:border-[#dcc3c3] hover:shadow-[0_10px_28px_-18px_rgb(94_10_32/45%)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wine-hover)]/40",
    className,
  );
  if (href) {
    return (
      <Link href={href} className={shell}>
        {body}
      </Link>
    );
  }
  return <div className={shell}>{body}</div>;
}

export function FieldLabel({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} data-field-label="" className="mb-1.5 block text-sm font-medium text-[#4f3d41]">
      {children}
    </label>
  );
}
