"use client";

import { useMemo, useState } from "react";
import { Radio } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { FieldLabel, Surface } from "@/src/components/common/page-parts";
import { toastApiError } from "@/src/lib/api-error";
import { formatDateTime, formatIsoDate, money } from "@/src/lib/format";
import { hasPermission } from "@/src/lib/permissions";
import { useAppSelector } from "@/src/store/hooks";
import { useGetAutoRatesQuery, usePutAutoRatesMutation } from "@/src/store/api/admin-api";
import type {
  AutoRateAdjustmentType,
  AutoRateInterval,
  AutoRatePutBody,
  AutoRateSource,
  AutoRatesState,
} from "@/src/types/auto-rates";

const rate = (value: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);

const INTERVALS: { value: AutoRateInterval; label: string }[] = [
  { value: "EVERY_10_MIN", label: "Every 10 minutes" },
  { value: "EVERY_30_MIN", label: "Every 30 minutes" },
  { value: "HOURLY", label: "Every hour" },
  { value: "EVERY_6_HOURS", label: "Every 6 hours" },
  { value: "EVERY_12_HOURS", label: "Every 12 hours" },
  { value: "DAILY", label: "Once a day" },
];

const MAX_PERCENT = 10;
const MAX_RUPEES = 1000;

type CardSection = "scheme" | "ecommerce";

type Draft = {
  enabled: boolean;
  notify: boolean;
  source: AutoRateSource;
  interval: AutoRateInterval;
  city: string;
  type: AutoRateAdjustmentType;
  amount: string;
  purities: string[];
};

function draftFrom(state: AutoRatesState, section: CardSection): Draft {
  const s = state.settings[section];
  const amount =
    s.adjustment.type === "PERCENT"
      ? String(s.adjustment.bps / 100)
      : s.adjustment.type === "PER_GRAM"
        ? String(s.adjustment.paisePerGram / 100)
        : "";
  return {
    enabled: s.enabled,
    notify: s.notify,
    source: s.source ?? "AKGSMA",
    interval: s.interval ?? (s.source === "NEBULA" ? "HOURLY" : "EVERY_10_MIN"),
    city: state.settings.city || "Ernakulam",
    type: s.adjustment.type,
    amount,
    purities: section === "ecommerce" ? [...(state.settings.ecommerce.purities ?? [])] : [],
  };
}

function parseAmount(draft: Draft): { ok: true; bps: number; paisePerGram: number } | { ok: false; message: string } {
  if (draft.type === "NONE") return { ok: true, bps: 0, paisePerGram: 0 };
  const value = Number(draft.amount.trim());
  if (!draft.amount.trim() || !Number.isFinite(value)) {
    return { ok: false, message: draft.type === "PERCENT" ? "Enter a percentage." : "Enter rupees per gram." };
  }
  if (draft.type === "PERCENT") {
    if (Math.abs(value) > MAX_PERCENT) return { ok: false, message: `Use a percentage between −${MAX_PERCENT}% and ${MAX_PERCENT}%.` };
    return { ok: true, bps: Math.round(value * 100), paisePerGram: 0 };
  }
  if (Math.abs(value) > MAX_RUPEES) return { ok: false, message: `Use an amount between −₹${MAX_RUPEES} and ₹${MAX_RUPEES} per gram.` };
  return { ok: true, bps: 0, paisePerGram: Math.round(value * 100) };
}

function adjustedRupees(boardRupees: number | null | undefined, draft: Draft): number | null {
  if (boardRupees == null) return null;
  const parsed = parseAmount(draft);
  if (!parsed.ok) return null;
  const base = boardRupees * 100;
  const paise =
    draft.type === "PERCENT"
      ? Math.round((base * (10_000 + parsed.bps)) / 10_000)
      : draft.type === "PER_GRAM"
        ? base + parsed.paisePerGram
        : base;
  return paise >= 1 ? paise / 100 : null;
}

function boardFor(state: AutoRatesState, source: AutoRateSource) {
  if (source === "NEBULA") return state.boards?.nebula ?? (state.board?.source === "NEBULA" ? state.board : null);
  return state.boards?.akgsma ?? (state.board?.source === "AKGSMA" ? state.board : state.board);
}

function boardLine(state: AutoRatesState, source: AutoRateSource, city: string) {
  const board = boardFor(state, source);
  if (source === "NEBULA" && state.nebulaConfigured === false) {
    return { tone: "bad" as const, text: "Nebula rates are not configured on the server yet. Your current rates stay as they are." };
  }
  if (!board) {
    return {
      tone: "bad" as const,
      text: source === "NEBULA"
        ? `Nebula ${city} rate unavailable right now. Your current rates stay as they are.`
        : "AKGSMA board unavailable right now. Your current rates stay as they are.",
    };
  }
  const prices = [
    board.gold24kPerGramRupees != null ? `24K ${money(board.gold24kPerGramRupees)}` : null,
    board.gold22kPerGramRupees != null ? `22K ${money(board.gold22kPerGramRupees)}` : null,
    board.gold18kPerGramRupees != null ? `18K ${money(board.gold18kPerGramRupees)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  if (!board.isToday) {
    return { tone: "wait" as const, text: `Waiting for today's rate. Latest is ${formatIsoDate(board.rateDate)} (${prices}).` };
  }
  if (!board.usable) {
    return { tone: "bad" as const, text: "Today's rate looks unusual, so nothing is applied automatically. Enter the rate yourself." };
  }
  const where = source === "NEBULA" ? `${board.city ?? city} · before GST` : "AKGSMA board";
  return { tone: "live" as const, text: `Today's ${where}, ${formatIsoDate(board.rateDate)}: ${prices}` };
}

const TONE_CLASS = {
  live: "bg-emerald-50 text-emerald-800",
  wait: "bg-amber-50 text-amber-800",
  bad: "bg-red-50 text-red-800",
} as const;

function appliedMessage(state: AutoRatesState, source: AutoRateSource): string | null {
  const applied = state.applied;
  if (!applied) return null;
  const statuses = [applied.status, ...Object.values(applied.purities ?? {}).map((p) => p.status)];
  const label = source === "NEBULA" ? "Nebula city rate" : "AKGSMA board";
  if (statuses.includes("APPLIED")) return `Saved. Today's rate was updated from the ${label}.`;
  if (statuses.includes("MANUAL_RATE_PRESENT")) return "Saved. Today's rate was entered by hand, so it stays. Automatic updates start tomorrow.";
  if (statuses.includes("BOARD_NOT_TODAY")) return `Saved. Your rate updates as soon as today's ${label} is available.`;
  if (statuses.includes("STORE_NOT_AVAILABLE")) return "Saved, but your plan does not include the online store.";
  if (statuses.includes("UNCHANGED")) return `Saved. Today's rate already matches the ${label}.`;
  return "Saved.";
}

/** Automatic scheme (22K) and online-store rates from AKGSMA or a Nebula city. */
export function AutoRateCard({ section }: { section: CardSection }) {
  const user = useAppSelector((s) => s.session.session?.user);
  const canWrite = hasPermission(user, section === "scheme" ? "gold-rate.write" : "ecommerce.write");
  const canNotify = hasPermission(user, "message.send");
  const query = useGetAutoRatesQuery(section);
  const [save, { isLoading: saving }] = usePutAutoRatesMutation();
  const [edits, setEdits] = useState<Draft | null>(null);

  const state = query.data;
  const saved = useMemo(() => (state ? draftFrom(state, section) : null), [state, section]);
  const draft = edits ?? saved;

  if (query.isLoading || !state || !saved || !draft) return null;

  const parsed = parseAmount(draft);
  const storePurities = draft.source === "NEBULA" ? (["18K", "22K", "24K"] as const) : (["18K", "22K"] as const);
  const purityError =
    section === "ecommerce" && draft.enabled && draft.purities.length === 0 ? "Pick at least one purity." : null;
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const board = boardLine(state, draft.source, draft.city);
  const last = section === "scheme" ? state.lastAuto.scheme : null;
  const lastStore = section === "ecommerce" ? state.lastAuto.ecommerce : null;
  const update = (patch: Partial<Draft>) => setEdits({ ...draft, ...patch });
  const liveBoard = boardFor(state, draft.source);
  const cities = state.cities?.length ? state.cities : ["Ernakulam"];

  const previewRows: { label: string; value: number | null }[] =
    section === "scheme"
      ? [{ label: "22K", value: adjustedRupees(liveBoard?.gold22kPerGramRupees, draft) }]
      : draft.purities.map((purity) => ({
          label: purity,
          value: adjustedRupees(
            purity === "24K"
              ? liveBoard?.gold24kPerGramRupees
              : purity === "22K"
                ? liveBoard?.gold22kPerGramRupees
                : liveBoard?.gold18kPerGramRupees,
            draft,
          ),
        }));

  async function onSave() {
    if (!parsed.ok || purityError) {
      toast.error(purityError ?? (parsed.ok ? "Check the settings." : parsed.message));
      return;
    }
    const body: AutoRatePutBody = {
      enabled: draft!.enabled,
      notify: draft!.enabled && canNotify ? draft!.notify : false,
      source: draft!.source,
      interval: draft!.source === "NEBULA" ? draft!.interval : "EVERY_10_MIN",
      city: draft!.city,
      adjustment:
        draft!.type === "PERCENT"
          ? { type: "PERCENT", bps: parsed.bps }
          : draft!.type === "PER_GRAM"
            ? { type: "PER_GRAM", paisePerGram: parsed.paisePerGram }
            : { type: "NONE" },
      ...(section === "ecommerce"
        ? { purities: draft!.purities.filter((purity) => draft!.source === "NEBULA" || purity !== "24K") }
        : {}),
    };
    try {
      const next = await save({ section, body }).unwrap();
      setEdits(draftFrom(next, section));
      toast.success(appliedMessage(next, draft!.source) ?? "Saved.");
    } catch (error) {
      toastApiError(error, "Could not save automatic rate settings");
    }
  }

  return (
    <Surface
      icon={Radio}
      title="Update rates automatically"
      description={
        section === "scheme"
          ? "Follow the AKGSMA board or a Nebula city 22K rate. A rate you enter yourself always replaces the automatic one."
          : "Follow the AKGSMA board or a Nebula city rate for the store. Nebula can also fill 24K. A rate you enter yourself always replaces the automatic one."
      }
      action={
        <Switch
          aria-label="Update rates automatically"
          checked={draft.enabled}
          disabled={!canWrite || saving}
          onCheckedChange={(enabled) => update({ enabled })}
        />
      }
    >
      <div className="grid gap-4 p-5">
        <p className={`rounded-xl px-4 py-3 text-sm font-medium ${TONE_CLASS[board.tone]}`}>{board.text}</p>

        {draft.enabled ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel>Rate source</FieldLabel>
                <Select
                  value={draft.source}
                  disabled={!canWrite || saving}
                  onValueChange={(v) => {
                    const source = v as AutoRateSource;
                    update({
                      source,
                      interval: source === "NEBULA" ? (draft.interval === "EVERY_10_MIN" ? "HOURLY" : draft.interval) : "EVERY_10_MIN",
                      purities: source === "AKGSMA" ? draft.purities.filter((p) => p !== "24K") : draft.purities,
                    });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AKGSMA">AKGSMA board</SelectItem>
                    <SelectItem value="NEBULA">Nebula city rate</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {draft.source === "NEBULA" ? (
                <div>
                  <FieldLabel>City</FieldLabel>
                  <Input
                    list="nebula-city-options"
                    value={draft.city}
                    disabled={!canWrite || saving}
                    onChange={(e) => update({ city: e.target.value })}
                    placeholder="Ernakulam"
                  />
                  <datalist id="nebula-city-options">
                    {cities.map((city) => (
                      <option key={city} value={city} />
                    ))}
                  </datalist>
                </div>
              ) : null}
            </div>

            {draft.source === "NEBULA" ? (
              <div>
                <FieldLabel>How often to update your rate</FieldLabel>
                <Select
                  value={draft.interval}
                  disabled={!canWrite || saving}
                  onValueChange={(v) => update({ interval: v as AutoRateInterval })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INTERVALS.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-xs text-ink-muted">Nebula live prices refresh every 10 minutes. Rates stored here are before GST.</p>
              </div>
            ) : null}

            {section === "ecommerce" ? (
              <div>
                <FieldLabel>Purities to follow</FieldLabel>
                <div className="flex flex-wrap items-center gap-5">
                  {storePurities.map((purity) => (
                    <label key={purity} className="flex items-center gap-2 text-sm font-medium">
                      <Checkbox
                        checked={draft.purities.includes(purity)}
                        disabled={!canWrite || saving}
                        onCheckedChange={(on) =>
                          update({
                            purities: on === true
                              ? [...draft.purities, purity]
                              : draft.purities.filter((p) => p !== purity),
                          })
                        }
                      />
                      {purity}
                    </label>
                  ))}
                  {draft.source === "AKGSMA" ? (
                    <span className="text-xs text-ink-muted">24K is available when you follow a Nebula city rate.</span>
                  ) : null}
                </div>
                {purityError ? <p className="mt-1 text-xs text-red-700">{purityError}</p> : null}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,10rem)]">
              <div>
                <FieldLabel>Your margin on the board rate</FieldLabel>
                <Select
                  value={draft.type}
                  disabled={!canWrite || saving}
                  onValueChange={(v) => update({ type: v as AutoRateAdjustmentType, amount: v === "NONE" ? "" : draft.amount })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">No margin</SelectItem>
                    <SelectItem value="PERCENT">Percent of the rate</SelectItem>
                    <SelectItem value="PER_GRAM">Rupees per gram</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {draft.type !== "NONE" ? (
                <div>
                  <FieldLabel>{draft.type === "PERCENT" ? "Percent" : "Rupees per gram"}</FieldLabel>
                  <Input
                    inputMode="decimal"
                    value={draft.amount}
                    disabled={!canWrite || saving}
                    placeholder={draft.type === "PERCENT" ? "1.5" : "50"}
                    onChange={(e) => update({ amount: e.target.value.replace(/[^0-9.-]/g, "") })}
                    aria-invalid={!parsed.ok}
                  />
                </div>
              ) : null}
            </div>
            {draft.type !== "NONE" ? (
              <p className={`-mt-2 text-xs ${parsed.ok ? "text-ink-muted" : "text-red-700"}`}>
                {parsed.ok ? "Use a minus sign to take off instead of add." : parsed.message}
              </p>
            ) : null}

            {previewRows.length > 0 ? (
              <div className="rounded-xl bg-surface-soft px-4 py-3 text-sm">
                <p className="text-xs text-ink-muted">Your rate from the latest board, before GST</p>
                <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
                  {previewRows.map((row) => (
                    <span key={row.label} className="font-semibold tabular-nums text-ink">
                      {row.label} {row.value != null ? `${rate(row.value)} / g` : "—"}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {canNotify ? (
              <div className="flex items-center justify-between rounded-xl border p-4">
                <div>
                  <p className="font-medium text-[#28161a]">Notify customers</p>
                  <p className="text-xs text-muted-foreground">
                    Send a push when the rate is updated automatically. Off by default. Nebula sends at most one push a day.
                  </p>
                </div>
                <Switch
                  checked={draft.notify}
                  disabled={!canWrite || saving}
                  onCheckedChange={(notify) => update({ notify })}
                />
              </div>
            ) : null}
          </>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-muted">
            {section === "scheme"
              ? last
                ? `Last automatic update ${formatDateTime(last.appliedAt)}: ${rate(last.ratePerGramPaise / 100)} / g`
                : "No automatic update yet."
              : lastStore && Object.values(lastStore).some(Boolean)
                ? `Last automatic update ${formatDateTime(
                    Object.values(lastStore)
                      .filter(Boolean)
                      .map((r) => r!.appliedAt)
                      .sort()
                      .at(-1)!,
                  )}`
                : "No automatic update yet."}
          </p>
          {canWrite ? (
            <Button type="button" onClick={onSave} disabled={!changed || saving || !parsed.ok || Boolean(purityError)}>
              {saving ? "Saving…" : "Save"}
            </Button>
          ) : (
            <p className="text-xs text-ink-muted">You can view this, but changing it needs rate permission.</p>
          )}
        </div>
      </div>
    </Surface>
  );
}
