"use client";
/* eslint-disable @next/next/no-img-element -- static brand asset from /public */
import { useCallback, useEffect, useState } from "react";
import { ArrowDownToLine, FileJson2, FileSpreadsheet, LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react";
import { SWARNA_GROW_LOGO_SRC } from "@/src/components/brand/brand-mark";
import { env } from "@/src/config/env";
import type { PublicBackupDetails } from "@/src/types/data-backup";
import "./backup-download-page.css";

type LoadState =
  | { kind: "loading" }
  | { kind: "ready"; details: PublicBackupDetails }
  | { kind: "unavailable" }
  | { kind: "removed"; removedAt: string | null; businessDate: string | null }
  | { kind: "error" };

const KIND_LABEL: Record<PublicBackupDetails["kind"], string> = {
  DAILY: "Daily backup",
  WEEKLY: "Weekly backup",
  MONTHLY: "Monthly backup",
  ON_DEMAND: "Backup on request",
};

/** Same names as the Excel sheets, in the same order. */
const SHEETS: Array<[string, string]> = [
  ["customers", "Customers"],
  ["schemes", "Schemes"],
  ["payments", "Payments"],
  ["scheme_plans", "Scheme plans"],
  ["payment_refunds", "Refunds"],
  ["ledger", "Ledger"],
  ["redemptions", "Redemptions"],
  ["gold_rates", "Gold rates"],
  ["cash_handovers", "Cash handovers"],
  ["cash_adjustments", "Cash adjustments"],
  ["store_products", "Store products"],
  ["store_orders", "Store orders"],
  ["store_bookings", "Store bookings"],
  ["digital_metal_wallets", "Digi Gold wallets"],
  ["digital_metal_journal", "Digi Gold journal"],
  ["gold_leases", "Gold leases"],
  ["support_tickets", "Support tickets"],
  ["branches", "Branches"],
  ["staff", "Staff"],
  ["audit_log", "Audit log (31 days)"],
];

function sizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function backupApi(code: string, suffix = ""): string {
  return `${env.apiBaseUrl.replace(/\/+$/, "")}/public/backups/${encodeURIComponent(code)}${suffix}`;
}

function istDateTime(value: string): { date: string; time: string } {
  const d = new Date(value);
  return {
    date: d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }),
    time: d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }),
  };
}

function Nav() {
  return (
    <nav className="bk-nav">
      <div className="bk-wrap bk-nav-row">
        <a href="https://swarnagrow.com" className="bk-logo" aria-label="Swarna Grow">
          <img src={SWARNA_GROW_LOGO_SRC} alt="Swarna Grow" width={64} height={38} />
        </a>
        <span className="bk-secure">
          <LockKeyhole aria-hidden />
          Private download
        </span>
      </div>
    </nav>
  );
}

async function removedState(response: Response): Promise<LoadState> {
  try {
    const json = (await response.json()) as { error?: { details?: { removedAt?: string | null; businessDate?: string | null } } };
    return { kind: "removed", removedAt: json.error?.details?.removedAt ?? null, businessDate: json.error?.details?.businessDate ?? null };
  } catch {
    return { kind: "removed", removedAt: null, businessDate: null };
  }
}

/** Public page linked from backup emails: /backup/<code>. No sign-in; the code is the key. */
export function BackupDownloadPage({ code }: { code: string }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const response = await fetch(backupApi(code), { headers: { accept: "application/json" }, cache: "no-store" });
      if (response.status === 404 || response.status === 400) {
        setState({ kind: "unavailable" });
        return;
      }
      if (response.status === 410) {
        setState(await removedState(response));
        return;
      }
      if (!response.ok) throw new Error(String(response.status));
      const json = (await response.json()) as { data: PublicBackupDetails };
      setState({ kind: "ready", details: json.data });
    } catch {
      setState({ kind: "error" });
    }
  }, [code]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    document.title = "Your data backup · Swarna Grow";
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => {
      meta.remove();
    };
  }, []);

  const onDownload = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const response = await fetch(backupApi(code, "/download"), {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: "{}",
      });
      if (response.status === 404) {
        setState({ kind: "unavailable" });
        return;
      }
      if (response.status === 410) {
        setState(await removedState(response));
        return;
      }
      if (response.status === 429) {
        setDownloadError("Too many attempts. Please wait a minute and try again.");
        return;
      }
      if (!response.ok) throw new Error(String(response.status));
      const json = (await response.json()) as { data: { url: string } };
      window.location.assign(json.data.url);
    } catch {
      setDownloadError("The download could not start. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="bk-page">
      <Nav />
      <main className="bk-wrap bk-main">
        {state.kind === "loading" && (
          <div className="bk-hero" aria-busy="true">
            <div className="bk-copy">
              <div className="bk-skel bk-skel-chip" />
              <div className="bk-skel bk-skel-h1" />
              <div className="bk-skel bk-skel-h1 short" />
              <div className="bk-skel bk-skel-line" />
              <div className="bk-skel bk-skel-btn" />
            </div>
            <div className="bk-card bk-skel-card" />
          </div>
        )}

        {state.kind === "unavailable" && (
          <section className="bk-empty">
            <span className="bk-empty-icon"><LockKeyhole aria-hidden /></span>
            <h1>This backup link is turned off</h1>
            <p>
              The link was switched off by the shop, or it isn&apos;t complete. The shop owner can still download every
              backup from <strong>Settings → Data backup</strong> in their Swarna Grow admin.
            </p>
          </section>
        )}

        {state.kind === "removed" && (
          <section className="bk-empty">
            <span className="bk-empty-icon"><LockKeyhole aria-hidden /></span>
            <h1>This backup has been removed</h1>
            <p>
              {state.businessDate ? <>The backup from {istDateTime(state.businessDate).date}</> : <>This backup</>} was kept for
              its full period and deleted{state.removedAt ? <> on {istDateTime(state.removedAt).date}</> : null}. Newer backups
              are in your latest emails, or in <strong>Settings → Data backup</strong> in your Swarna Grow admin.
            </p>
          </section>
        )}

        {state.kind === "error" && (
          <section className="bk-empty">
            <h1>We couldn&apos;t load this backup</h1>
            <p>Check your internet connection and try again.</p>
            <button type="button" className="bk-btn" onClick={() => void load()}>Try again</button>
          </section>
        )}

        {state.kind === "ready" && <ReadyView details={state.details} downloading={downloading} downloadError={downloadError} onDownload={onDownload} />}
      </main>
      <footer className="bk-foot">
        <div className="bk-wrap">Swarna Grow · Gold scheme software for jewellers · GroQuik Solutions, Kerala</div>
      </footer>
    </div>
  );
}

function ReadyView({
  details,
  downloading,
  downloadError,
  onDownload,
}: {
  details: PublicBackupDetails;
  downloading: boolean;
  downloadError: string | null;
  onDownload: () => void;
}) {
  const asOf = istDateTime(details.dataAsOf);
  const sheets = SHEETS.map(([key, label]) => ({ key, label, rows: details.rowCounts[key] ?? 0 }));
  const withData = sheets.filter((sheet) => sheet.rows > 0);
  const shown = (withData.length ? withData : sheets).slice(0, 6);
  const more = (withData.length ? withData.length : sheets.length) - shown.length;
  const totalRows = sheets.reduce((sum, sheet) => sum + sheet.rows, 0);

  return (
    <div className="bk-hero">
      <div className="bk-copy">
        <span className="bk-chip">
          <i aria-hidden />
          {KIND_LABEL[details.kind] ?? "Data backup"} · {asOf.date}
        </span>
        <h1>
          Your <span className="bk-mark">data backup</span> is ready.
        </h1>
        <p className="bk-lede">
          All data for <strong>{details.shopName ?? "your shop"}</strong> as of {asOf.date}, {asOf.time} IST:
          customers, schemes, payments, store orders and more.
        </p>

        <div className="bk-actions">
          <button type="button" className="bk-btn" disabled={downloading} onClick={onDownload}>
            {downloading ? <LoaderCircle className="bk-spin" aria-hidden /> : <ArrowDownToLine aria-hidden />}
            {downloading ? "Starting download…" : "Download backup"}
          </button>
          <span className="bk-file">
            <strong>{sizeLabel(details.sizeBytes)}</strong> · zip
            {details.keptUntil ? <> · kept until {istDateTime(details.keptUntil).date}</> : null}
          </span>
        </div>
        {downloadError && <p className="bk-error" role="alert">{downloadError}</p>}

        <ul className="bk-points">
          <li><FileSpreadsheet aria-hidden />Excel file, one sheet per section</li>
          <li><FileJson2 aria-hidden />Same data as JSON for your software</li>
          <li><ShieldCheck aria-hidden />Contains customer details, keep it private</li>
        </ul>
      </div>

      <div className="bk-visual">
        <div className="bk-card">
          <div className="bk-card-head">
            <span className="bk-xl"><FileSpreadsheet aria-hidden /></span>
            <div className="bk-card-title">
              <strong title={details.fileName}>{details.fileName}</strong>
              <span>{totalRows.toLocaleString("en-IN")} rows · {sheets.length} sheets</span>
            </div>
          </div>
          <ul className="bk-sheets">
            {shown.map((sheet) => (
              <li key={sheet.key}>
                <span>{sheet.label}</span>
                <b>{sheet.rows.toLocaleString("en-IN")}</b>
              </li>
            ))}
          </ul>
          {more > 0 && <p className="bk-more">+ {more} more sheet{more === 1 ? "" : "s"} inside</p>}
          <div className="bk-tabs" aria-hidden>
            {shown.slice(0, 3).map((sheet, index) => (
              <span key={sheet.key} className={index === 0 ? "on" : undefined}>{sheet.label}</span>
            ))}
            <span>+</span>
          </div>
        </div>
        <div className="bk-float">
          <span className="bk-float-icon"><LockKeyhole aria-hidden /></span>
          <div>
            <strong>Private link</strong>
            <span>Every download is recorded for the shop</span>
          </div>
        </div>
      </div>
    </div>
  );
}
