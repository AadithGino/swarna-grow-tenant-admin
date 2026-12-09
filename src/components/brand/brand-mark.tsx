/* eslint-disable @next/next/no-img-element -- static brand asset from /public, same file the landing page uses */
import { cn } from "@/lib/utils";

/** Maroon mark, for white and cream backgrounds (same file the landing page uses, cropped). */
export const SWARNA_GROW_LOGO_SRC = "/brand/swarna-grow-logo.png";
/** Warm-white mark, for maroon backgrounds (sidebar, login panels). */
export const SWARNA_GROW_LOGO_LIGHT_SRC = "/brand/swarna-grow-logo-light.png";

/**
 * Swarna Grow logo (the trapezoid "S" mark) with the wordmark.
 * `tone="dark"` is for maroon panels (sidebar, login); `tone="light"` for white or cream backgrounds.
 */
export function BrandMark({
  compact = false,
  tone = "dark",
  className,
}: {
  compact?: boolean;
  tone?: "dark" | "light";
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <img
        src={tone === "dark" ? SWARNA_GROW_LOGO_LIGHT_SRC : SWARNA_GROW_LOGO_SRC}
        alt={compact ? "Swarna Grow" : ""}
        width={56}
        height={33}
        className="h-[33px] w-[56px] shrink-0 object-contain"
      />
      {!compact && (
        <div className="min-w-0">
          <div
            className={cn(
              "whitespace-nowrap text-[0.98rem] font-extrabold tracking-[0.1em]",
              tone === "dark" ? "text-white" : "text-[#3d0c15]",
            )}
          >
            SWARNA GROW
          </div>
          <div
            className={cn(
              "mt-0.5 whitespace-nowrap text-[0.66rem] font-semibold tracking-[0.18em]",
              tone === "dark" ? "text-[#e9c98e]" : "text-[#a5833f]",
            )}
          >
            GOLD SCHEME OS
          </div>
        </div>
      )}
    </div>
  );
}
