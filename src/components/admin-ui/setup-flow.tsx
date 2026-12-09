"use client";

import Link from "next/link";
import { ArrowRight, Check, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SetupStep } from "@/src/lib/setup-steps";

/**
 * A short guided setup: progress bar, one row per step, and a button for the
 * next thing to do. Disappears once every step is done.
 */
export function SetupFlow({
  title,
  description,
  steps,
  tour,
  className,
}: {
  title: string;
  description?: string;
  steps: SetupStep[];
  tour?: string;
  className?: string;
}) {
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const next = steps.find((s) => !s.done && !s.external) ?? steps.find((s) => !s.done);
  const pct = Math.round((done / steps.length) * 100);

  return (
    <section
      data-tour={tour}
      aria-label={title}
      className={cn("overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgb(67_15_25/4%)]", className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0">
          <h2 className="text-[1rem] font-semibold text-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-[0.84rem] text-ink-muted">{description}</p> : null}
        </div>
        {next && !next.external && next.href ? (
          <Button asChild size="sm" className="rounded-lg">
            <Link href={next.href}>
              {next.action ?? "Continue"} <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        ) : null}
      </div>
      <div className="px-5">
        <div className="flex items-center gap-3">
          <div
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-soft"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={steps.length}
            aria-valuenow={done}
            aria-label={`${done} of ${steps.length} steps done`}
          >
            <div className="h-full rounded-full bg-wine transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <span className="shrink-0 text-[0.78rem] font-medium tabular-nums text-ink-muted">
            {done} of {steps.length} done
          </span>
        </div>
      </div>
      <ol className="mt-3 divide-y divide-line-soft border-t border-line-soft">
        {steps.map((step, i) => {
          const isNext = step.key === next?.key;
          const body = (
            <>
              <span
                aria-hidden
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full text-[0.72rem] font-semibold",
                  step.done
                    ? "bg-good text-white"
                    : step.external
                      ? "bg-surface-soft text-ink-muted"
                      : isNext
                        ? "bg-wine text-white"
                        : "border border-line text-ink-muted",
                )}
              >
                {step.done ? <Check className="size-3.5" /> : step.external ? <Clock3 className="size-3.5" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[0.9rem] font-medium", step.done ? "text-ink-muted" : "text-ink")}>
                  {step.title}
                  <span className="sr-only">{step.done ? " (done)" : step.external ? " (waiting on Swarna Grow)" : ""}</span>
                </span>
                <span className="block text-[0.8rem] leading-snug text-ink-muted">{step.detail}</span>
              </span>
              {!step.done && !step.external && step.href ? (
                <ArrowRight className={cn("size-4 shrink-0", isNext ? "text-wine" : "text-ink-faint")} aria-hidden />
              ) : null}
            </>
          );
          return (
            <li key={step.key}>
              {!step.done && !step.external && step.href ? (
                <Link
                  href={step.href}
                  className={cn("flex items-center gap-3 px-5 py-3 transition-colors hover:bg-[#fffaf8]", isNext && "bg-[#fffaf8]")}
                >
                  {body}
                </Link>
              ) : (
                <div className="flex items-center gap-3 px-5 py-3">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
