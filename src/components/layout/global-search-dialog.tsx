"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  ClipboardList,
  Gift,
  HandCoins,
  History,
  Link2,
  Loader2,
  ReceiptText,
  Settings,
  UserPlus,
  UsersRound,
  Wallet,
  Zap,
  Headphones,
  FileBarChart,
} from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useActingBranchId } from "@/src/hooks/use-acting-branch-id";
import { useDebouncedValue } from "@/src/hooks/use-debounced-value";
import {
  listSearchQueryForApi,
  sanitizeListSearchQueryInput,
  shouldSkipListSearchQuery,
} from "@/src/lib/list-date-range";
import { useGetGlobalSearchQuery } from "@/src/store/api/admin-api";
import { hasPermission } from "@/src/lib/permissions";
import { readRecentCustomers, type RecentCustomer } from "@/src/lib/recent-customers";
import { useAppSelector } from "@/src/store/hooks";
import type { GlobalSearchKind } from "@/src/types/domain";
const KIND_ICON: Record<GlobalSearchKind, typeof UsersRound> = {
  CUSTOMER: UsersRound,
  ENROLLMENT: ClipboardList,
  RECEIPT: ReceiptText,
  REDEMPTION: Gift,
};

type QuickAction = {
  id: string;
  label: string;
  hint: string;
  href: string;
  icon: typeof UsersRound;
  /** Extra words that match it in the box. */
  keywords: string;
  permission?: string;
};

/** ⌘K quick actions: each opens the right page, with its dialog already open where there is one. */
export const QUICK_ACTIONS: QuickAction[] = [
  { id: "collect", label: "Collect payment", hint: "Record a cash, UPI or card instalment", href: "/?action=collect", icon: HandCoins, keywords: "pay payment collect cash upi receipt instalment", permission: "payment.record" },
  { id: "new-customer", label: "Create customer", hint: "Add a new customer", href: "/customers?action=create", icon: UserPlus, keywords: "new add customer register", permission: "customer.write" },
  { id: "new-enrollment", label: "New enrollment", hint: "Enrol a customer in a scheme", href: "/enrollments?action=create", icon: ClipboardList, keywords: "enrol enroll scheme join plan new", permission: "scheme.write" },
  { id: "payment-link", label: "Send payment link", hint: "From the dues list", href: "/dues", icon: Link2, keywords: "link online pay whatsapp share due", permission: "payment.record" },
  { id: "dues", label: "Open dues & overdue", hint: "Who has to pay", href: "/dues", icon: CalendarClock, keywords: "dues overdue late defaulter grace", permission: "scheme.read" },
  { id: "cash", label: "Receive cash from staff", hint: "Cash control", href: "/cash-control", icon: Wallet, keywords: "cash handover accept staff balance", permission: "cash.handover.accept" },
  { id: "redemptions", label: "Redemption queue", hint: "Maturity & redemption", href: "/maturity?view=queue", icon: Gift, keywords: "redeem redemption maturity matured handover", permission: "redemption.read" },
  { id: "support", label: "Support desk", hint: "Customer requests", href: "/support", icon: Headphones, keywords: "support ticket complaint grievance help", permission: "grievance.read" },
  { id: "reports", label: "Reports", hint: "Collections and more", href: "/reports", icon: FileBarChart, keywords: "report export collection summary", permission: "report.read" },
  { id: "settings", label: "Settings", hint: "Shop, branding, backups, OTP usage", href: "/settings", icon: Settings, keywords: "settings profile branding backup otp gst", permission: "settings.read" },
];

export function matchQuickActions(query: string, can: (permission?: string) => boolean) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return QUICK_ACTIONS.filter((action) => can(action.permission)).filter((action) => {
    if (!words.length) return true;
    const text = `${action.label} ${action.keywords}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export function GlobalSearchDialog({
  open,
  onOpenChange,
  query,
  onQueryChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  query: string;
  onQueryChange: (value: string) => void;
}) {
  const router = useRouter();
  const branchId = useActingBranchId();
  const user = useAppSelector((state) => state.session.session?.user);
  const [recent, setRecent] = useState<RecentCustomer[]>([]);
  useEffect(() => {
    if (open) setRecent(readRecentCustomers());
  }, [open]);
  const can = (permission?: string) => !permission || hasPermission(user, permission);
  const actions = matchQuickActions(query.trim(), can).slice(0, query.trim() ? 4 : 6);
  const debouncedQ = useDebouncedValue(query.trim(), 280);
  const searchQuery = useGetGlobalSearchQuery(
    {
      q: listSearchQueryForApi(debouncedQ) || debouncedQ,
      branchId,
      limit: 6,
    },
    {
      skip:
        !open || debouncedQ.length < 2 || shouldSkipListSearchQuery(debouncedQ),
    },
  );

  const groups = useMemo(
    () => searchQuery.data?.groups ?? [],
    [searchQuery.data?.groups],
  );
  const hasQuery = debouncedQ.length >= 2;
  const loading = hasQuery && searchQuery.isFetching;

  const flatCount = useMemo(
    () => groups.reduce((n, g) => n + g.items.length, 0),
    [groups],
  );

  function go(href: string) {
    onOpenChange(false);
    router.push(href);
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      shouldFilter={false}
      title="Search"
      description="Search customers, enrollments, receipts and redemptions, or jump to an action"
      className="sm:max-w-xl"
    >
      <CommandInput
        placeholder="Search a name, phone, enrollment or receipt — or type an action"
        value={query}
        onValueChange={(value) =>
          onQueryChange(sanitizeListSearchQueryInput(value))
        }
      />
      <CommandList>
        {actions.length ? (
          <CommandGroup heading="Quick actions">
            {actions.map((action) => (
              <CommandItem key={action.id} value={`action ${action.label}`} onSelect={() => go(action.href)}>
                <action.icon className="text-[var(--wine)]" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{action.label}</div>
                  <div className="truncate text-xs text-muted-foreground">{action.hint}</div>
                </div>
                <Zap className="size-3.5 text-muted-foreground" aria-hidden />
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}
        {!hasQuery && recent.length ? (
          <>
            <CommandSeparator />
            <CommandGroup heading="Recently opened">
              {recent.map((row) => (
                <CommandItem key={row.id} value={`recent ${row.name}`} onSelect={() => go(`/customers/${row.id}`)}>
                  <History className="text-[var(--wine)]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{row.name}</div>
                    {row.subtitle ? <div className="truncate text-xs text-muted-foreground">{row.subtitle}</div> : null}
                  </div>
                  {can("payment.record") ? (
                    <CollectButton onClick={() => go(`/customers/${row.id}?action=collect`)} />
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        ) : null}
        {!hasQuery ? (
          actions.length || recent.length ? null : <CommandEmpty>Type at least 2 characters to search.</CommandEmpty>
        ) : loading && flatCount === 0 ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Searching…
          </div>
        ) : flatCount === 0 ? (
          actions.length ? null : <CommandEmpty>No matches for “{debouncedQ}”.</CommandEmpty>
        ) : (
          <>
          {searchQuery.data?.suggestion ? (
            <p className="px-3 pb-1 pt-2 text-xs text-muted-foreground" data-testid="search-suggestion">
              Showing results for <span className="font-semibold text-foreground">{searchQuery.data.suggestion}</span>
            </p>
          ) : null}
          {groups.map((group, index) => {
            const Icon = KIND_ICON[group.kind] ?? UsersRound;
            return (
              <div key={group.kind}>
                {index > 0 || actions.length ? <CommandSeparator /> : null}
                <CommandGroup heading={group.label}>
                  {group.items.map((item) => (
                    <CommandItem
                      key={`${item.kind}-${item.id}`}
                      value={`${item.title} ${item.subtitle ?? ""}`}
                      onSelect={() => go(item.href)}
                    >
                      <Icon className="text-[var(--wine)]" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{item.title}</div>
                        {item.subtitle ? (
                          <div className="truncate text-xs text-muted-foreground">
                            {item.subtitle}
                          </div>
                        ) : null}
                      </div>
                      {item.kind === "CUSTOMER" && can("payment.record") ? (
                        <CollectButton onClick={() => go(`/customers/${item.id}?action=collect`)} />
                      ) : null}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </div>
            );
          })}
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}

/** Small "Collect" button inside a result row; doesn't trigger the row itself. */
function CollectButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#e4d7d2] bg-white px-2 py-1 text-xs font-semibold text-[var(--wine)] hover:bg-[var(--wine-tint)]"
      onPointerDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      <HandCoins className="size-3.5" /> Collect
    </button>
  );
}

export function useGlobalSearchHotkey(onOpen: () => void) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpen();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpen]);
}
