"use client";

import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";

const DEFAULT_DEEP_LINK = "evoluxe://payment-return";

function readDeepLinkBase(): string {
  const raw = process.env.NEXT_PUBLIC_FLUTTER_APP_DEEP_LINK?.trim();
  return raw || DEFAULT_DEEP_LINK;
}

function deepLinkFor(base: string): string {
  const qs = window.location.search.replace(/^\?/, "");
  return qs ? `${base}?${qs}` : base;
}

/** PhonePe `redirectUrl` landing page for Flutter (hosted checkout). Opens the native app; payment truth is API poll. */
export function FlutterPaymentReturnBridgePage() {
  const deepLinkBase = readDeepLinkBase();
  const [deepLink, setDeepLink] = useState(deepLinkBase);
  const [attempted, setAttempted] = useState(false);

  useEffect(() => {
    const link = deepLinkFor(deepLinkBase);
    setDeepLink(link);
    window.location.replace(link);
    const retry = window.setTimeout(() => {
      window.location.href = link;
    }, 700);
    const ready = window.setTimeout(() => setAttempted(true), 1400);
    return () => {
      window.clearTimeout(retry);
      window.clearTimeout(ready);
    };
  }, [deepLinkBase]);

  return (
    <div
      className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#fcf7f1] px-5 py-10 text-[#221219]"
      style={{ fontFamily: "var(--font-inter), Inter, system-ui, sans-serif" }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-28 -top-24 size-80 rounded-full bg-[#f8f0de]" />
        <div className="absolute -bottom-32 -right-20 size-96 rounded-full bg-[#f6ede3]" />
      </div>

      <main className="relative w-full max-w-[400px]">
        <div className="mb-7 flex items-center justify-center gap-2.5">
          <img src="/lp/logo/logo-only.png" alt="" className="size-9 object-contain" />
          <span className="text-[15px] font-semibold tracking-[-0.02em]">SwarnaGrow</span>
        </div>

        <section className="rounded-[28px] border border-[#ede0d4] bg-white px-6 pb-7 pt-8 shadow-[0_1px_2px_rgba(34,18,25,0.05),0_28px_50px_-28px_rgba(62,12,21,0.38)]">
          <div className="relative mx-auto grid size-20 place-items-center">
            <span className="absolute inset-0 rounded-full bg-[#f8f0de]" />
            <span className="absolute inset-1.5 rounded-full border border-[#e2c88f]" />
            <span className="relative grid size-14 place-items-center rounded-full bg-gradient-to-br from-[#7c2231] to-[#3d0c15] text-white shadow-[0_12px_24px_-14px_rgba(61,12,21,0.9)]">
              <Smartphone className="size-7" strokeWidth={1.75} aria-hidden />
            </span>
          </div>

          <p className="mt-6 text-center text-[11px] font-bold uppercase tracking-[0.2em] text-[#a8884a]">
            Checkout closed
          </p>
          <h1 className="mt-2 text-center text-[1.7rem] font-semibold leading-[1.15] tracking-[-0.03em]">
            Open the app
          </h1>
          <p className="mx-auto mt-3 max-w-[30ch] text-center text-[15px] leading-relaxed text-[#57444c]">
            PhonePe sent you back here. The jeweller app opens next and shows this payment.
          </p>

          <a
            href={deepLink}
            className="mt-7 flex h-[3.15rem] items-center justify-center rounded-full bg-gradient-to-br from-[#7c2231] to-[#5e1622] text-[15px] font-semibold text-white shadow-[0_12px_22px_-14px_rgba(94,22,34,0.95)] transition-transform active:scale-[0.98]"
          >
            Open the app
          </a>

          <p className="mt-4 text-center text-[13px] leading-relaxed text-[#7a656e]">
            {attempted
              ? "Still here? Tap the button, or switch back to the app yourself."
              : "Opening the app…"}
          </p>
        </section>
      </main>
    </div>
  );
}
