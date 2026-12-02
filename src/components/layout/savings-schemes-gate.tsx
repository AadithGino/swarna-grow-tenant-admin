"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useSavingsSchemesEnabled } from "@/src/lib/savings-schemes-enabled";

/** Blocks scheme admin screens when the jeweller only runs the shop (or digital metals). */
export function SavingsSchemesGate({ children }: { children: React.ReactNode }) {
  const { schemesEnabled } = useSavingsSchemesEnabled();
  if (schemesEnabled) return children;
  return (
    <div className="mx-auto max-w-lg rounded-2xl border bg-white p-8 text-center">
      <h1 className="text-xl font-bold text-[#1a1014]">Savings schemes are off</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        This jeweller does not run gold savings plans. Use the online store for catalogue, orders, and bookings.
      </p>
      <Button asChild className="mt-6">
        <Link href="/ecommerce">Open online store</Link>
      </Button>
    </div>
  );
}
