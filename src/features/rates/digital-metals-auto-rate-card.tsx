"use client";

import { useMemo, useState } from "react";
import { Radio } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { formatDateTime, money } from "@/src/lib/format";
import { hasPermission } from "@/src/lib/permissions";
import { useAppSelector } from "@/src/store/hooks";
import {
  useGetDigitalMetalsAutoRatesQuery,
  usePutDigitalMetalsAutoRatesMutation,
} from "@/src/store/api/admin-api";
import type { AutoRateAdjustmentType, AutoRateInterval, AutoRatesState } from "@/src/types/auto-rates";

const INTERVALS: { value: AutoRateInterval; label: string }[] = [
  { value: "EVERY_10_MIN", label: "Every 10 minutes" },
  { value: "EVERY_30_MIN", label: "Every 30 minutes" },
  { value: "HOURLY", label: "Every hour" },
  { value: "EVERY_6_HOURS", label: "Every 6 hours" },
  { value: "EVERY_12_HOURS", label: "Every 12 hours" },
  { value: "DAILY", label: "Once a day" },
];

type AdjDraft = { type: AutoRateAdjustmentType; amount: string };

type Draft = {
  enabled: boolean;
  interval: AutoRateInterval;
  city: string;
  buy: AdjDraft;
  sell: AdjDraft;
};

function adjFrom(raw?: { type?: AutoRateAdjustmentType; bps?: number; paisePerGram?: number }): AdjDraft {
  const type = raw?.type ?? "NONE";
  const amount =
    type === "PERCENT" ? String((raw?.bps ?? 0) / 100) : type === "PER_GRAM" ? String((raw?.paisePerGram ?? 0) / 100) : "";
  return { type, amount };
}

function draftFrom(state: AutoRatesState): Draft {
  const s = state.settings.digitalMetals;
  return {
    enabled: s.enabled,
    interval: s.interval ?? "EVERY_10_MIN",
    city: state.settings.city || "Ernakulam",
    buy: adjFrom(s.buyAdjustment),
    sell: adjFrom(s.sellAdjustment),
  };
}

function parseAdj(draft: AdjDraft): { ok: true; body: { type: AutoRateAdjustmentType; bps?: number; paisePerGram?: number } } | { ok: false; message: string } {
  if (draft.type === "NONE") return { ok: true, body: { type: "NONE" } };
  const value = Number(draft.amount.trim());
  if (!draft.amount.trim() || !Number.isFinite(value)) {
    return { ok: false, message: draft.type === "PERCENT" ? "Enter a percentage." : "Enter rupees per gram." };
  }
  if (draft.type === "PERCENT") return { ok: true, body: { type: "PERCENT", bps: Math.round(value * 100) } };
  return { ok: true, body: { type: "PER_GRAM", paisePerGram: Math.round(value * 100) } };
}

function applyAdj(boardRupees: number | null | undefined, draft: AdjDraft): number | null {
  if (boardRupees == null) return null;
  const parsed = parseAdj(draft);
  if (!parsed.ok) return null;
  const base = boardRupees * 100;
  const paise =
    parsed.body.type === "PERCENT"
      ? Math.round((base * (10_000 + (parsed.body.bps ?? 0))) / 10_000)
      : parsed.body.type === "PER_GRAM"
        ? base + (parsed.body.paisePerGram ?? 0)
        : base;
  return paise >= 1 ? paise / 100 : null;
}

/** Digital gold buy/sell from the Nebula city 24K rate, before GST. Silver stays manual. */
export function DigitalMetalsAutoRateCard() {
  const user = useAppSelector((s) => s.session.session?.user);
  const canWrite = hasPermission(user, "digital-metals.rates.write");
  const query = useGetDigitalMetalsAutoRatesQuery();
  const [save, { isLoading: saving }] = usePutDigitalMetalsAutoRatesMutation();
  const [edits, setEdits] = useState<Draft | null>(null);
  const state = query.data;
  const saved = useMemo(() => (state ? draftFrom(state) : null), [state]);
  const draft = edits ?? saved;
  if (query.isLoading || !state || !saved || !draft) return null;

  const board = state.boards?.nebula;
  const gold24 = board?.gold24kPerGramRupees ?? state.preview.digitalMetals?.gold24kPerGramRupees ?? null;
  const buyPreview = applyAdj(gold24, draft.buy);
  const sellPreview = applyAdj(gold24, draft.sell);
  const buyParsed = parseAdj(draft.buy);
  const sellParsed = parseAdj(draft.sell);
  const spreadError = buyPreview != null && sellPreview != null && sellPreview > buyPreview
    ? "The sell rate cannot be higher than the buy rate."
    : null;
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  const cities = state.cities?.length ? state.cities : ["Ernakulam"];
  const update = (patch: Partial<Draft>) => setEdits({ ...draft, ...patch });

  async function onSave() {
    if (!buyParsed.ok || !sellParsed.ok || spreadError) {
      toast.error(spreadError ?? (!buyParsed.ok ? buyParsed.message : !sellParsed.ok ? sellParsed.message : "Check the settings."));
      return;
    }
    try {
      const next = await save({
        enabled: draft!.enabled,
        interval: draft!.interval,
        city: draft!.city,
        buyAdjustment: buyParsed.body,
        sellAdjustment: sellParsed.body,
      }).unwrap();
      setEdits(draftFrom(next));
      toast.success(next.applied?.status === "APPLIED" ? "Saved. Digital gold now follows Nebula 24K." : "Saved.");
    } catch (error) {
      toastApiError(error, "Could not save digital metal automatic rates");
    }
  }

  return (
    <Surface
      icon={Radio}
      title="Follow Nebula 24K for digital gold"
      description="Buy and sell rates can follow the chosen city's 24K rate, before GST. Silver stays manual. A rate you publish yourself today always wins."
      action={
        <Switch
          aria-label="Update digital gold from Nebula"
          checked={draft.enabled}
          disabled={!canWrite || saving}
          onCheckedChange={(enabled) => update({ enabled })}
        />
      }
    >
      <div className="grid gap-4 p-5">
        <p className={`rounded-xl px-4 py-3 text-sm font-medium ${board?.usable ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
          {state.nebulaConfigured === false
            ? "Nebula rates are not configured on the server yet."
            : gold24 != null
              ? `Today's ${board?.city ?? draft.city} 24K, before GST: ${money(gold24)} / g`
              : "Nebula 24K is unavailable right now. The current digital gold rate stays as it is."}
        </p>

        {draft.enabled ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel>City</FieldLabel>
                <Input
                  list="nebula-dm-city-options"
                  value={draft.city}
                  disabled={!canWrite || saving}
                  onChange={(e) => update({ city: e.target.value })}
                />
                <datalist id="nebula-dm-city-options">
                  {cities.map((city) => (
                    <option key={city} value={city} />
                  ))}
                </datalist>
              </div>
              <div>
                <FieldLabel>How often to update</FieldLabel>
                <Select value={draft.interval} disabled={!canWrite || saving} onValueChange={(v) => update({ interval: v as AutoRateInterval })}>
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
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {(["buy", "sell"] as const).map((side) => (
                <div key={side} className="rounded-xl border p-4">
                  <FieldLabel>{side === "buy" ? "Buy margin (customer pays)" : "Sell margin (customer receives)"}</FieldLabel>
                  <Select
                    value={draft[side].type}
                    disabled={!canWrite || saving}
                    onValueChange={(v) => update({ [side]: { type: v as AutoRateAdjustmentType, amount: v === "NONE" ? "" : draft[side].amount } })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">No margin</SelectItem>
                      <SelectItem value="PERCENT">Percent of 24K</SelectItem>
                      <SelectItem value="PER_GRAM">Rupees per gram</SelectItem>
                    </SelectContent>
                  </Select>
                  {draft[side].type !== "NONE" ? (
                    <Input
                      className="mt-2"
                      inputMode="decimal"
                      value={draft[side].amount}
                      disabled={!canWrite || saving}
                      placeholder={side === "sell" ? "-30" : "20"}
                      onChange={(e) => update({ [side]: { ...draft[side], amount: e.target.value.replace(/[^0-9.-]/g, "") } })}
                    />
                  ) : null}
                </div>
              ))}
            </div>
            {spreadError ? <p className="text-xs text-red-700">{spreadError}</p> : null}
            <div className="rounded-xl bg-surface-soft px-4 py-3 text-sm">
              <p className="text-xs text-ink-muted">Preview from Nebula 24K, before GST</p>
              <p className="mt-1 font-semibold tabular-nums">
                Buy {buyPreview != null ? `${money(buyPreview)} / g` : "—"} · Sell {sellPreview != null ? `${money(sellPreview)} / g` : "—"}
              </p>
            </div>
          </>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-muted">
            {state.lastAuto.digitalMetals
              ? `Last automatic update ${formatDateTime(state.lastAuto.digitalMetals.appliedAt)}`
              : "No automatic digital gold update yet."}
          </p>
          {canWrite ? (
            <Button type="button" onClick={onSave} disabled={!changed || saving || !buyParsed.ok || !sellParsed.ok || Boolean(spreadError)}>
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
