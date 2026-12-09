/**
 * One stylesheet for every Terms / Privacy document, so the template and a jeweller's own
 * HTML look the same. Used on the public page and inside the platform preview iframe.
 * Everything is scoped under `.legal-doc`.
 */
export const LEGAL_DOC_CSS = `
.legal-doc { color: #221219; font-family: var(--font-inter), Inter, ui-sans-serif, system-ui, -apple-system, sans-serif; font-size: 15.5px; line-height: 1.7; overflow-wrap: anywhere; }
.legal-doc > :first-child { margin-top: 0; }
.legal-doc h1 { font-size: 30px; line-height: 1.2; font-weight: 800; letter-spacing: -0.01em; margin: 0 0 6px; }
.legal-doc h2 { font-size: 19px; line-height: 1.35; font-weight: 750; margin: 34px 0 10px; padding-top: 18px; border-top: 1px solid #eadfd3; }
.legal-doc h3 { font-size: 16px; font-weight: 700; margin: 22px 0 8px; }
.legal-doc h4, .legal-doc h5, .legal-doc h6 { font-size: 15px; font-weight: 700; margin: 18px 0 6px; }
.legal-doc p { margin: 0 0 12px; color: #3b2a31; }
.legal-doc em { color: #7a6870; }
.legal-doc ul, .legal-doc ol { margin: 0 0 14px; padding-left: 22px; color: #3b2a31; }
.legal-doc li { margin: 0 0 7px; padding-left: 2px; }
.legal-doc li::marker { color: var(--legal-accent, #7c2231); }
.legal-doc a { color: var(--legal-accent, #7c2231); text-decoration: underline; text-underline-offset: 2px; }
.legal-doc strong, .legal-doc b { font-weight: 700; color: #221219; }
.legal-doc blockquote { margin: 14px 0; padding: 10px 16px; border-left: 3px solid var(--legal-accent, #7c2231); background: #fcf7f1; border-radius: 0 10px 10px 0; }
.legal-doc hr { border: 0; border-top: 1px solid #eadfd3; margin: 26px 0; }
.legal-doc table { width: 100%; border-collapse: collapse; margin: 10px 0 18px; font-size: 14.5px; }
.legal-doc th, .legal-doc td { border: 1px solid #eadfd3; padding: 8px 10px; text-align: left; vertical-align: top; }
.legal-doc th { background: #fcf7f1; font-weight: 700; }
.legal-doc pre, .legal-doc code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; background: #f6efe6; border-radius: 6px; }
.legal-doc code { padding: 1px 5px; }
.legal-doc pre { padding: 12px; overflow-x: auto; }
@media (max-width: 640px) { .legal-doc { font-size: 15px; } .legal-doc h1 { font-size: 25px; } .legal-doc h2 { font-size: 17.5px; } }
`;

/** Full HTML document for a sandboxed preview iframe (no scripts run inside it). */
export function legalPreviewDocument(html: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:24px;background:#fff}${LEGAL_DOC_CSS}</style></head><body><article class="legal-doc">${html}</article></body></html>`;
}
