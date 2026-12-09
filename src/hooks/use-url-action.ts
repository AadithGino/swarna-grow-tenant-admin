"use client";

import { useState } from "react";

/**
 * True when the page was opened with `?action=<name>` (for example from a ⌘K quick action).
 * Read once on first render; the parameter is then removed so a refresh doesn't reopen it.
 */
export function useUrlAction(name: string): boolean {
  const [hit] = useState(() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get("action") !== name) return false;
    params.delete("action");
    const rest = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`);
    return true;
  });
  return hit;
}
