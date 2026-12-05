"use client";

import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Surface } from "@/src/components/common/page-parts";
import { StatusBadge } from "@/src/components/common/status-badge";
import { toastApiError } from "@/src/lib/api-error";
import { useSetPlatformGoldLeaseMutation } from "@/src/store/api/platform-api";
import type { PlatformTenantDetail } from "@/src/types/platform";

/** Custom per-jeweller module: Gold Lease (lock gold for a term, monthly bonus credited by the jeweller). */
export function PlatformTenantGoldLeaseCard({ tenant }: { tenant: PlatformTenantDetail }) {
  const [save, state] = useSetPlatformGoldLeaseMutation();
  const features = tenant.subscription?.features as Record<string, boolean> | undefined;
  const on = features?.goldLease === true;
  const digitalMetalsOn = features?.digitalMetals === true;
  return (
    <Surface
      title="Custom module: Gold Lease"
      description="Customers lock part of their digital gold for a fixed term and earn a monthly bonus credited by the jeweller. Switching it off stops new leases; running leases are still serviced and released."
      action={<StatusBadge status={on ? "ACTIVE" : "INACTIVE"} />}
    >
      <div className="p-5">
        <label className="flex cursor-pointer flex-col gap-2 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Gold Lease</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {digitalMetalsOn ? "Needs Digital gold & silver (on)." : "Turn on Digital gold & silver first."}
            </p>
          </div>
          <Switch
            checked={on}
            disabled={state.isLoading || (!on && !digitalMetalsOn)}
            onCheckedChange={async (next) => {
              try {
                await save({ tenantId: tenant.id, enabled: next }).unwrap();
                toast.success(next ? "Gold Lease switched on" : "Gold Lease switched off for new leases");
              } catch (err) {
                toastApiError(err);
              }
            }}
          />
        </label>
      </div>
    </Surface>
  );
}
