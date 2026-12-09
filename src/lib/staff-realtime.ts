"use client";

/**
 * Live staff alerts: Socket.IO namespace "/staff" on the API (path /realtime). The token is read
 * fresh on every (re)connect, so refreshed access tokens are picked up automatically.
 */
import { io, type Socket } from "socket.io-client";
import { env } from "@/src/config/env";
import { readStoredAccessToken } from "@/src/lib/auth-token-storage";
import type { StaffNotification } from "@/src/types/usage-reports";

export const STAFF_NOTIFICATION_EVENT = "notification.new";

function realtimeOrigin() {
  try {
    return new URL(env.apiBaseUrl).origin;
  } catch {
    return "http://localhost:4000";
  }
}

let socket: Socket | null = null;
let users = 0;

/**
 * Starts (or joins) the shared staff socket. Returns a function that stops listening; the socket
 * closes when the last listener leaves. Does nothing in mock mode or when signed out.
 */
export function subscribeStaffAlerts(handlers: {
  onNotification: (row: StaffNotification) => void;
  onStatus?: (connected: boolean) => void;
}): () => void {
  if (typeof window === "undefined" || env.useMocks || !readStoredAccessToken("tenant")) {
    handlers.onStatus?.(false);
    return () => {};
  }
  if (!socket) {
    socket = io(`${realtimeOrigin()}/staff`, {
      path: "/realtime",
      auth: (cb) => cb({ token: readStoredAccessToken("tenant") ?? "" }),
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 30_000,
    });
  }
  users += 1;
  const onNotification = (row: StaffNotification) => handlers.onNotification(row);
  const onConnect = () => handlers.onStatus?.(true);
  const onDisconnect = () => handlers.onStatus?.(false);
  socket.on(STAFF_NOTIFICATION_EVENT, onNotification);
  socket.on("connect", onConnect);
  socket.on("disconnect", onDisconnect);
  socket.on("connect_error", onDisconnect);
  handlers.onStatus?.(socket.connected);
  return () => {
    socket?.off(STAFF_NOTIFICATION_EVENT, onNotification);
    socket?.off("connect", onConnect);
    socket?.off("disconnect", onDisconnect);
    socket?.off("connect_error", onDisconnect);
    users -= 1;
    if (users <= 0 && socket) {
      socket.disconnect();
      socket = null;
      users = 0;
    }
  };
}

/** A short two-note chime (no audio file needed). Silently does nothing if audio is blocked. */
export function playAlertChime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes: Array<[number, number]> = [[880, 0], [1320, 0.14]];
    for (const [freq, at] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.32);
    }
    setTimeout(() => void ctx.close(), 800);
  } catch {
    /* audio not available */
  }
}
