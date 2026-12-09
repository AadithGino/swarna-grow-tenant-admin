"use client";

/* eslint-disable @next/next/no-img-element -- the shop's own logo */
import { AlertTriangle, Palette } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Surface } from "@/src/components/common/page-parts";
import { toastApiError } from "@/src/lib/api-error";
import { brandInitials, buildTenantTheme } from "@/src/lib/tenant-theme";
import { useSetPlatformTenantCustomBrandingMutation } from "@/src/store/api/platform-api";
import type { PlatformTenantDetail } from "@/src/types/platform";

/** Platform tenant → Provisioning: turn the jeweller's own branding on for their admin panel. */
export function PlatformTenantCustomBrandingCard({ tenant }: { tenant: PlatformTenantDetail }) {
  const summary = tenant.customBranding;
  const [save, saving] = useSetPlatformTenantCustomBrandingMutation();
  if (!summary) return null;
  const theme = buildTenantTheme(summary.primaryColor, summary.accentColor);
  const name = summary.displayName || tenant.businessName;
  const logo = summary.logoUrl ?? null;

  return (
    <Surface
      icon={Palette}
      title="Custom branding"
      description="When on, this jeweller's admin panel shows their own logo, colours and name instead of Swarna Grow."
      action={
        <label className="flex items-center gap-2 text-sm font-semibold">
          <span>{summary.enabled ? "On" : "Off"}</span>
          <Switch
            checked={summary.enabled}
            disabled={saving.isLoading}
            aria-label="Custom branding"
            onCheckedChange={async (checked) => {
              try {
                await save({ tenantId: tenant.id, enabled: checked }).unwrap();
                toast.success(checked ? "Custom branding turned on" : "Custom branding turned off");
              } catch (err) {
                toastApiError(err, "Could not change custom branding");
              }
            }}
          />
        </label>
      }
    >
      <div className="grid gap-5 p-5 lg:grid-cols-[1fr_17rem]">
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            The jeweller sets the logo, colours and display name in their own Settings → Branding. Staff see the change
            the next time they open the panel. The jeweller login screen, emails and the backup download page stay Swarna Grow.
          </p>
          {!summary.hasLogo ? (
            <p className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              No logo uploaded yet. The panel will show the shop&apos;s initials until they add one.
            </p>
          ) : null}
          {!summary.hasColours ? (
            <p className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              No brand colour set yet. The Swarna Grow colours are used until they pick one.
            </p>
          ) : null}
          {summary.updatedAt ? (
            <p className="text-xs text-muted-foreground">
              Last changed {new Date(summary.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
            </p>
          ) : null}
        </div>

        <div aria-label="Preview" className="overflow-hidden rounded-2xl border border-[#eaded9]">
          <div className="flex items-center gap-3 px-4 py-3" style={{ background: `linear-gradient(180deg, ${theme["--side-1"]}, ${theme["--side-3"]})` }}>
            {logo ? (
              <span className="flex size-9 items-center justify-center overflow-hidden rounded-lg bg-white p-1">
                <img src={logo} alt="" className="max-h-full max-w-full object-contain" />
              </span>
            ) : (
              <span className="flex size-9 items-center justify-center rounded-lg text-sm font-black" style={{ background: theme["--side-active"], color: theme["--side-active-ink"] }}>
                {brandInitials(name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-white">{name}</p>
              <p className="text-[0.6rem] font-semibold uppercase tracking-[0.18em]" style={{ color: theme["--side-gold-muted"] }}>Admin</p>
            </div>
          </div>
          <div className="space-y-2 bg-white p-4">
            <span className="inline-flex rounded-lg px-3 py-1.5 text-xs font-semibold text-white" style={{ background: theme["--wine"] }}>Primary button</span>
            <p className="text-xs font-semibold" style={{ color: theme["--gold"] }}>Highlight text</p>
            <div className="flex gap-1.5">
              {(["--wine", "--wine-mid", "--wine-soft", "--gold-bright", "--gold-soft"] as const).map((key) => (
                <span key={key} className="size-5 rounded-md border border-black/5" style={{ background: theme[key] }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Surface>
  );
}
