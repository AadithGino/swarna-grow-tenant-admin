"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BellRing,
  CheckCheck,
  Headphones,
  IdCard,
  IndianRupee,
  ShoppingBag,
  Coins,
  Gift,
  HandCoins,
  Scale,
  Wallet,
  Volume2,
  VolumeX,
  MessageSquareReply,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { playAlertChime, subscribeStaffAlerts } from "@/src/lib/staff-realtime";
import {
  useGetStaffNotificationsQuery,
  useMarkAllStaffNotificationsReadMutation,
  useMarkStaffNotificationReadMutation,
} from "@/src/store/api/admin-api";
import type { StaffNotification, StaffNotificationType } from "@/src/types/usage-reports";

const ICON: Record<StaffNotificationType, typeof Bell> = {
  SUPPORT_TICKET_NEW: Headphones,
  SUPPORT_TICKET_REPLY: MessageSquareReply,
  ONLINE_PAYMENT_RECEIVED: IndianRupee,
  STORE_ORDER_PAID: ShoppingBag,
  KYC_SUBMITTED: IdCard,
  REDEMPTION_REQUESTED: Gift,
  CASH_HANDOVER_SUBMITTED: Wallet,
  DIGITAL_METAL_PURCHASE: Coins,
  DIGITAL_METAL_SELL: HandCoins,
  WALLET_REDEMPTION_REQUESTED: Gift,
  DIGITAL_METAL_REDEMPTION_CHARGE_PAID: IndianRupee,
  GOLD_LEASE_STARTED: Scale,
  AIRA_SELL_QUOTE: HandCoins,
};

const PAYMENT_TOAST_TYPES = new Set<StaffNotificationType>([
  "ONLINE_PAYMENT_RECEIVED",
  "STORE_ORDER_PAID",
  "DIGITAL_METAL_PURCHASE",
  "DIGITAL_METAL_REDEMPTION_CHARGE_PAID",
]);

/** Alerts that pop up as a toast (with the chime) as well as landing in the bell. */
const TOAST_TYPES = new Set<StaffNotificationType>(["SUPPORT_TICKET_NEW", "SUPPORT_TICKET_REPLY"]);
const SOUND_KEY = "sg-alert-sound";
const PAYMENT_TOAST_KEY = "sg-alert-payment-toasts";
const POLL_MS = 60_000;

function readFlag(key: string, fallback: boolean) {
  try {
    const value = localStorage.getItem(key);
    return value == null ? fallback : value === "1";
  } catch {
    return fallback;
  }
}

function writeFlag(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {
    /* per-visit only */
  }
}

function ago(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

function isToday(iso: string) {
  const d = (x: Date) => new Date(x.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  return d(new Date(iso)) === d(new Date());
}

function Row({ item, onOpen }: { item: StaffNotification; onOpen: (item: StaffNotification) => void }) {
  const Icon = ICON[item.type] ?? Bell;
  const content = (
    <>
      <span
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg",
          item.read ? "bg-[#f3eeec] text-[#857a7d]" : "bg-[var(--wine-soft)] text-[var(--wine)]",
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[0.86rem] leading-5", item.read ? "text-[#4f3d41]" : "font-semibold text-[#28161a]")}>{item.title}</span>
        {item.body ? <span className="mt-0.5 block truncate text-xs text-[#776a6d]">{item.body}</span> : null}
        <span className="mt-0.5 block text-[0.7rem] text-[#9a8d90]">{ago(item.createdAt)}</span>
      </span>
      {!item.read ? <span className="mt-2 size-2 shrink-0 rounded-full bg-[var(--wine)]" aria-label="Unread" /> : null}
    </>
  );
  const className = "flex w-full gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-[#faf5f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wine)]/40";
  return item.link ? (
    <Link href={item.link} className={className} onClick={() => onOpen(item)}>
      {content}
    </Link>
  ) : (
    <button type="button" className={className} onClick={() => onOpen(item)}>
      {content}
    </button>
  );
}

/** Top-bar bell: the staff member's alerts, live over the staff socket (polls when offline). */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(false);
  const [sound, setSound] = useState(() => readFlag(SOUND_KEY, true));
  const [paymentToasts, setPaymentToasts] = useState(() => readFlag(PAYMENT_TOAST_KEY, false));
  const prefs = useRef({ sound, paymentToasts });
  useEffect(() => {
    prefs.current = { sound, paymentToasts };
  }, [sound, paymentToasts]);

  const query = useGetStaffNotificationsQuery(undefined, { pollingInterval: live ? 0 : POLL_MS });
  const [markRead] = useMarkStaffNotificationReadMutation();
  const [markAll, markAllState] = useMarkAllStaffNotificationsReadMutation();
  const refetch = query.refetch;

  useEffect(() => {
    return subscribeStaffAlerts({
      onStatus: setLive,
      onNotification: (row) => {
        void refetch();
        const loud = TOAST_TYPES.has(row.type) || (prefs.current.paymentToasts && PAYMENT_TOAST_TYPES.has(row.type));
        if (!loud) return;
        if (prefs.current.sound) playAlertChime();
        toast(row.title, {
          description: row.body ?? undefined,
          icon: <BellRing className="size-4 text-[var(--wine)]" />,
          duration: 8000,
          action: row.link ? { label: "Open", onClick: () => window.location.assign(row.link as string) } : undefined,
        });
      },
    });
  }, [refetch]);

  const items = query.data?.items ?? [];
  const unread = query.data?.unread ?? 0;
  const today = items.filter((item) => isToday(item.createdAt));
  const earlier = items.filter((item) => !isToday(item.createdAt));

  const openItem = (item: StaffNotification) => {
    if (!item.read) void markRead(item.id);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-11 shrink-0 rounded-xl text-[#28161a]"
          aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        >
          <Bell className="size-5" />
          {unread > 0 ? (
            <span className="absolute right-1.5 top-1.5 grid min-w-[1.15rem] place-items-center rounded-full bg-[var(--wine)] px-1 text-[0.65rem] font-bold leading-[1.15rem] text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-1.5rem))] rounded-2xl p-0">
        <div className="flex items-center justify-between gap-2 border-b border-[#efe5e1] px-4 py-3">
          <div>
            <p className="font-bold text-[#28161a]">Notifications</p>
            <p className="text-xs text-[#857a7d]">{live ? "Live" : "Updates every minute"}</p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={sound ? "Turn alert sound off" : "Turn alert sound on"}
              title={sound ? "Sound on" : "Sound off"}
              onClick={() => {
                setSound(!sound);
                writeFlag(SOUND_KEY, !sound);
              }}
            >
              {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              disabled={!unread || markAllState.isLoading}
              onClick={() => void markAll()}
            >
              <CheckCheck className="size-3.5" /> Mark all read
            </Button>
          </div>
        </div>
        <div className="max-h-[min(28rem,70vh)] overflow-y-auto p-1.5">
          {query.isLoading ? (
            <p className="px-3 py-6 text-center text-sm text-[#857a7d]">Loading…</p>
          ) : items.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <Bell className="mx-auto size-6 text-[#c9bcbf]" aria-hidden />
              <p className="mt-2 text-sm font-semibold text-[#4f3d41]">You&apos;re all caught up</p>
              <p className="mt-1 text-xs text-[#857a7d]">New support tickets, online payments, KYC and redemption requests and cash handovers show up here.</p>
            </div>
          ) : (
            <>
              {today.length ? <p className="px-3 pb-1 pt-2 text-[0.68rem] font-bold uppercase tracking-wide text-[#9a8d90]">Today</p> : null}
              {today.map((item) => <Row key={item.id} item={item} onOpen={openItem} />)}
              {earlier.length ? <p className="px-3 pb-1 pt-3 text-[0.68rem] font-bold uppercase tracking-wide text-[#9a8d90]">Earlier</p> : null}
              {earlier.map((item) => <Row key={item.id} item={item} onOpen={openItem} />)}
            </>
          )}
        </div>
        <label className="flex items-center gap-2 border-t border-[#efe5e1] px-4 py-2.5 text-xs text-[#5c4a4e]">
          <input
            type="checkbox"
            className="size-3.5 accent-[var(--wine)]"
            checked={paymentToasts}
            onChange={(event) => {
              setPaymentToasts(event.target.checked);
              writeFlag(PAYMENT_TOAST_KEY, event.target.checked);
            }}
          />
          Also pop up online payments as they arrive
        </label>
      </PopoverContent>
    </Popover>
  );
}
