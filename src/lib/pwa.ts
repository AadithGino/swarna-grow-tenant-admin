"use client";

/**
 * Admin "install as an app": registers the service worker and keeps the browser's install
 * prompt so the user menu can offer "Install app". The prompt event can fire before React
 * mounts, so the listener is attached as soon as this module loads.
 */
import { useEffect, useState } from "react";

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

export function registerAdminServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (process.env.NODE_ENV !== "production") return;
  const run = () => void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  if (document.readyState === "complete") run();
  else window.addEventListener("load", run, { once: true });
}

export function isRunningAsInstalledApp() {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** `canInstall` is true when the browser offers installing; `install()` shows its prompt. */
export function usePwaInstall() {
  const [available, setAvailable] = useState(() => Boolean(deferred));
  useEffect(() => {
    const update = () => setAvailable(Boolean(deferred));
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  const install = async () => {
    if (!deferred) return false;
    const event = deferred;
    await event.prompt();
    const choice = await event.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    deferred = null;
    notify();
    return choice.outcome === "accepted";
  };
  return { canInstall: available && !isRunningAsInstalledApp(), install };
}
