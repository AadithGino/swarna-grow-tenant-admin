"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { AssistantFloatingWindow } from "@/src/components/assistant/AssistantFloatingWindow";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Sidekick as a modal: a panel that slides in over the page from the right, with the page dimmed
 * behind it. The page layout never moves. Closes on the close button, Esc (handled inside the
 * window) or a click on the dimmed page; focus moves in on open and back to the opener on close.
 * Phones get the panel full screen. Guided tours draw above it (their layer is z-90+).
 */
export function AssistantPanel({
  open,
  onOpenChange,
  wide,
  onToggleWide,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wide: boolean;
  onToggleWide: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel || panel.contains(document.activeElement)) return;
      (panel.querySelector<HTMLElement>("textarea") ?? panel.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    }, 40);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open]);

  if (!open) return null;

  function trapTab(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key !== "Tab") return;
    const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
      (el) => el.offsetParent !== null,
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="fixed inset-0 z-[70]">
      <div
        aria-hidden
        data-sidekick-backdrop=""
        className="absolute inset-0 bg-[#1d0a0e]/35 motion-safe:animate-in motion-safe:fade-in"
        onClick={() => onOpenChange(false)}
      />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Sidekick assistant"
        onKeyDown={trapTab}
        className={cn(
          "absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-[-24px_0_48px_-24px_rgb(29_10_14/45%)]",
          "motion-safe:animate-in motion-safe:slide-in-from-right-8 motion-safe:duration-200",
          wide ? "sm:w-[min(45rem,92vw)]" : "sm:w-[27.5rem]",
        )}
      >
        <AssistantFloatingWindow open={open} onOpenChange={onOpenChange} wide={wide} onToggleWide={onToggleWide} />
      </aside>
    </div>
  );
}
