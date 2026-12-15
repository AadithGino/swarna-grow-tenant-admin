import { cn } from "@/lib/utils";

/** Where a published rate came from: typed in by staff, or filled in from the AKGSMA board. */
export function RateSourceBadge({
  kind,
  className,
}: {
  kind?: string | null;
  className?: string;
}) {
  const auto = kind === "AKGSMA_AUTO";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold",
        auto ? "bg-emerald-50 text-emerald-800" : "bg-surface-soft text-ink-muted",
        className,
      )}
      title={auto ? "Filled in automatically from the AKGSMA board" : "Entered by your team"}
    >
      {auto ? "AKGSMA · auto" : "Manual"}
    </span>
  );
}
