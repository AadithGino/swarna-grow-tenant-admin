"use client";

/**
 * Saved views for list pages: remembers each staff member's last filters per page (on this
 * device) and lets them save named views. Search text is never restored automatically, so a page
 * doesn't open pre-filtered by an old search; it is kept inside named views.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useAppSelector } from "@/src/store/hooks";

export type SavedView<T> = { name: string; value: T };

const MAX_VIEWS = 12;

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: this visit only */
  }
}

function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function useSavedViews<T extends Record<string, unknown>>({
  pageKey,
  value,
  apply,
  defaults,
  noRestore = ["q"],
}: {
  /** Stable id for the page, e.g. "dues". */
  pageKey: string;
  /** The page's current filters. */
  value: T;
  /** Sets the page's filters (only the keys given). */
  apply: (next: Partial<T>) => void;
  /** What "Reset filters" goes back to. */
  defaults: T;
  /** Keys not brought back from the last visit (search text by default). */
  noRestore?: Array<keyof T>;
}) {
  const userId = useAppSelector((state) => state.session.session?.user?.id ?? "anon");
  const tenantId = useAppSelector((state) => state.session.session?.tenant?.id ?? "t");
  const base = `sg-views:${tenantId}:${userId}:${pageKey}`;
  const [views, setViews] = useState<SavedView<T>[]>(() => (typeof window === "undefined" ? [] : read<SavedView<T>[]>(`${base}:named`) ?? []));
  const restored = useRef(false);
  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });

  // Bring back the last filters once, when the page opens.
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const last = read<Partial<T>>(`${base}:last`);
    if (!last) return;
    const next: Partial<T> = {};
    for (const [key, v] of Object.entries(last)) {
      if (!noRestore.includes(key as keyof T) && key in defaults) (next as Record<string, unknown>)[key] = v;
    }
    if (Object.keys(next).length) applyRef.current(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per page open
  }, [base]);

  // Remember the current filters as the user changes them.
  useEffect(() => {
    if (!restored.current) return;
    write(`${base}:last`, value);
  }, [base, value]);

  const saveView = useCallback(
    (name: string) => {
      const trimmed = name.trim().slice(0, 40);
      if (!trimmed) return;
      setViews((current) => {
        const next = [{ name: trimmed, value }, ...current.filter((v) => v.name.toLowerCase() !== trimmed.toLowerCase())].slice(0, MAX_VIEWS);
        write(`${base}:named`, next);
        return next;
      });
    },
    [base, value],
  );

  const deleteView = useCallback(
    (name: string) => {
      setViews((current) => {
        const next = current.filter((v) => v.name !== name);
        write(`${base}:named`, next);
        return next;
      });
    },
    [base],
  );

  const applyView = useCallback((view: SavedView<T>) => applyRef.current({ ...defaults, ...view.value }), [defaults]);
  const reset = useCallback(() => applyRef.current(defaults), [defaults]);

  const activeView = views.find((view) => same(view.value, value))?.name ?? null;
  const isDefault = same(value, defaults);

  return { views, saveView, deleteView, applyView, reset, activeView, isDefault };
}
