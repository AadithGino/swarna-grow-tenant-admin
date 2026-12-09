"use client";
/* eslint-disable @next/next/no-img-element -- the shop's own logo (signed URL) */
import { useEffect, useState } from "react";
import { FileText, LoaderCircle, Phone, ShieldCheck } from "lucide-react";
import { env } from "@/src/config/env";
import type { LegalPageKind, PublicLegalPage } from "@/src/types/legal-pages";
import { LEGAL_DOC_CSS } from "./legal-doc-styles";
import "./legal-page.css";

type LoadState =
  | { kind: "loading" }
  | { kind: "ready"; page: PublicLegalPage }
  | { kind: "missing" }
  | { kind: "error" };

const HEX = /^#[0-9a-f]{6}$/i;
const TAB_LABEL: Record<LegalPageKind, string> = { terms: "Terms & Conditions", privacy: "Privacy Policy" };

function legalApi(code: string, kind: LegalPageKind): string {
  return `${env.apiBaseUrl.replace(/\/+$/, "")}/public/legal/${encodeURIComponent(code)}/${kind}`;
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "J";
}

/** Public page: /legal/{TENANT_CODE}/terms and /legal/{TENANT_CODE}/privacy */
export function LegalPage({ tenantCode, kind }: { tenantCode: string; kind: LegalPageKind }) {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    setState({ kind: "loading" });
    (async () => {
      try {
        const response = await fetch(legalApi(tenantCode, kind), { headers: { accept: "application/json" } });
        if (cancelled) return;
        if (response.status === 404 || response.status === 400) return setState({ kind: "missing" });
        if (!response.ok) return setState({ kind: "error" });
        const json = (await response.json()) as { data: PublicLegalPage };
        if (!cancelled) setState({ kind: "ready", page: json.data });
      } catch {
        if (!cancelled) setState({ kind: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tenantCode, kind]);

  useEffect(() => {
    if (state.kind === "ready") document.title = `${state.page.title} · ${state.page.tenant.name}`;
  }, [state]);

  const page = state.kind === "ready" ? state.page : null;
  const accent = page?.tenant.primaryColor && HEX.test(page.tenant.primaryColor) ? page.tenant.primaryColor : "#7c2231";
  const code = page?.tenant.code ?? tenantCode.toUpperCase();

  return (
    <div className="lg-page" style={{ ["--legal-accent" as string]: accent }}>
      <style>{LEGAL_DOC_CSS}</style>
      <header className="lg-nav">
        <div className="lg-wrap lg-nav-row">
          <div className="lg-brand">
            {page?.tenant.logoUrl ? (
              <span className="lg-logo"><img src={page.tenant.logoUrl} alt="" /></span>
            ) : (
              <span className="lg-logo lg-logo-initials">{initials(page?.tenant.name ?? code)}</span>
            )}
            <span className="lg-brand-name">{page?.tenant.name ?? " "}</span>
          </div>
          <nav className="lg-tabs" aria-label="Legal pages">
            {(["terms", "privacy"] as const).map((k) => (
              <a key={k} href={`/legal/${encodeURIComponent(code)}/${k}`} className="lg-tab" aria-current={k === kind ? "page" : undefined}>
                {k === "terms" ? <FileText aria-hidden /> : <ShieldCheck aria-hidden />}
                <span>{TAB_LABEL[k]}</span>
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="lg-wrap lg-main">
        {state.kind === "loading" ? (
          <div className="lg-state"><LoaderCircle className="lg-spin" aria-hidden /> Loading…</div>
        ) : null}
        {state.kind === "missing" ? (
          <div className="lg-state">
            <h1>Page not found</h1>
            <p>We could not find this jeweller. Please check the link and try again.</p>
          </div>
        ) : null}
        {state.kind === "error" ? (
          <div className="lg-state">
            <h1>Something went wrong</h1>
            <p>Please refresh the page in a moment.</p>
          </div>
        ) : null}
        {page ? (
          <article className="lg-card">
            {/* Server-sanitized HTML: allowlisted tags only, no scripts, styles or event handlers. */}
            <div className="legal-doc" dangerouslySetInnerHTML={{ __html: page.html }} />
            {page.tenant.supportNumber || page.tenant.email ? (
              <div className="lg-help">
                <Phone aria-hidden />
                <span>
                  Questions? Contact {page.tenant.name}
                  {page.tenant.supportNumber ? <> at <a href={`tel:${page.tenant.supportNumber.replace(/[^\d+]/g, "")}`}>{page.tenant.supportNumber}</a></> : null}
                  {page.tenant.email ? <>{page.tenant.supportNumber ? " or " : " at "}<a href={`mailto:${page.tenant.email}`}>{page.tenant.email}</a></> : null}.
                </span>
              </div>
            ) : null}
          </article>
        ) : null}
      </main>

      <footer className="lg-foot">
        <div className="lg-wrap">Powered by <a href="https://swarnagrow.com" target="_blank" rel="noopener noreferrer">Swarna Grow</a></div>
      </footer>
    </div>
  );
}
