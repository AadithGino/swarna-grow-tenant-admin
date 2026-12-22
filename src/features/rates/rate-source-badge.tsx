import { cn } from "@/lib/utils";

/** Where a published rate came from: typed in by staff, AKGSMA, or Nebula. */
export function RateSourceBadge({
  kind,
  className,
}: {
  kind?: string | null;
  className?: string;
}) {
  const akgsma = kind === "AKGSMA_AUTO";
  const nebula = kind === "NEBULA_AUTO";
  const auto = akgsma || nebula;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold",
        auto ? "bg-emerald-50 text-emerald-800" : "bg-surface-soft text-ink-muted",
        className,
      )}
      title={
        nebula
          ? "Filled in automatically from Nebula city rates"
          : akgsma
            ? "Filled in automatically from the AKGSMA board"
            : "Entered by your team"
      }
    >
      {nebula ? "Nebula · auto" : akgsma ? "AKGSMA · auto" : "Manual"}
    </span>
  );
}

export function isAutoRateKind(kind?: string | null) {
  return kind === "AKGSMA_AUTO" || kind === "NEBULA_AUTO";
}
