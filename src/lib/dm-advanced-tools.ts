"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * "Show advanced tools" for Digital gold (hedge book, procurement). Remembered per browser:
 * there is no shop-level setting for it without a backend change.
 */
const KEY = "sg.dm.advancedTools";
const EVENT = "sg:dm-advanced-tools";

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function useDmAdvancedTools(): [boolean, (next: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(read());
    const sync = () => setOn(read());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const set = useCallback((next: boolean) => {
    try {
      window.localStorage.setItem(KEY, next ? "1" : "0");
    } catch {
      // Private mode: the switch still works for this visit.
    }
    setOn(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [on, set];
}
