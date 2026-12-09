"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useBrowserPathname } from "@/src/hooks/use-browser-pathname";
import { BarChart3, Bell, History, Home, LogOut, Search, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/src/store/hooks";
import { clearAgentSession, hydrateAgentSession } from "@/src/store/slices/agent-session-slice";
import { useAgentLogoutMutation, useGetAgentMeQuery } from "@/src/store/api/agent-api";
import { realmHasStoredSession } from "@/src/lib/auth-token-storage";
import { recordPortalNavigation } from "@/src/lib/portal-nav";

const nav = [
  { href: "/agent", label: "Home", icon: Home, exact: true },
  { href: "/agent/collect", label: "Collect", icon: Search, exact: false },
  { href: "/agent/history", label: "History", icon: History, exact: false },
  { href: "/agent/report", label: "Report", icon: BarChart3, exact: false },
  { href: "/agent/account", label: "Account", icon: UserRound, exact: false },
] as const;

export function AgentShell({ children }: { children: React.ReactNode }) {
  const pathname = useBrowserPathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { session, hydrated } = useAppSelector((state) => state.agentSession);
  const [logout] = useAgentLogoutMutation();
  const { data: me } = useGetAgentMeQuery(undefined, { skip: !session });

  useEffect(() => {
    if (!hydrated) dispatch(hydrateAgentSession());
  }, [dispatch, hydrated]);

  useEffect(() => {
    if (pathname) recordPortalNavigation(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!hydrated) return;
    if (!session || !realmHasStoredSession("agent")) {
      router.replace(
        `/agent/login?next=${encodeURIComponent(pathname || "/agent")}`,
      );
    }
  }, [hydrated, router, session, pathname]);

  const active = (item: (typeof nav)[number]) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  const signOut = async () => {
    if (session?.refreshToken) {
      await logout({ refreshToken: session.refreshToken }).catch(() => undefined);
    }
    dispatch(clearAgentSession());
    router.replace("/agent/login");
  };

  if (!hydrated || !session || !realmHasStoredSession("agent")) {
    return (
      <div className="agent-theme grid min-h-screen place-items-center">
        <div className="size-10 animate-spin rounded-full border-4 border-[#ecd8dd] border-t-[var(--wine)]" />
      </div>
    );
  }

  const tenantLabel = me?.tenantName ?? session.selectedTenant.displayName;
  const branchLabel =
    me?.branchName ?? session.user.branchName ?? "Assigned branch";

  return (
    <div className="agent-theme min-h-screen text-[#21171a]">
      <header className="sticky top-0 z-40 border-b border-[#e8ded8] bg-[#fffefa]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1180px] items-center gap-3 px-4 sm:px-6">
          <Link href="/agent" className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[var(--wine)] text-lg font-black text-white shadow-sm">
              S
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-black tracking-wide text-[var(--wine)]">
                {tenantLabel}
              </span>
              <span className="block truncate text-[.7rem] font-semibold text-[#8c8184]">
                {branchLabel} · Collection desk
              </span>
            </span>
          </Link>
          <nav className="ml-auto hidden items-center gap-1 lg:flex">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-xl px-4 py-2.5 text-sm font-bold",
                  active(item)
                    ? "bg-[#f7edf0] text-[var(--wine)]"
                    : "text-[#746b6e] hover:bg-[#faf5f1]",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <Link
            href="/agent/notifications"
            className="ml-auto grid size-10 place-items-center rounded-full border border-[#e8ded8] bg-white text-[#6d6265] lg:ml-2"
            aria-label="Notifications"
          >
            <Bell className="size-[1.1rem]" />
          </Link>
          <button
            type="button"
            onClick={signOut}
            className="grid size-10 place-items-center rounded-full border border-[#e8ded8] bg-white text-[#6d6265]"
            aria-label="Sign out"
          >
            <LogOut className="size-[1.1rem]" />
          </button>
        </div>
      </header>
      <main className="mx-auto min-h-[calc(100vh-72px)] max-w-[1180px] px-4 pb-[7.5rem] pt-6 sm:px-6 sm:pt-8 lg:pb-12">
        {children}
      </main>
      <nav
        className="agent-safe-bottom fixed inset-x-0 bottom-0 z-40 isolate border-t border-[#e8ded8] bg-[#fffefa] px-1 pt-1.5 shadow-[0_-12px_32px_rgba(63,28,38,.08)] lg:hidden"
        aria-label="Primary navigation"
      >
        <div className="mx-auto flex h-14 max-w-lg items-center justify-between">
          {nav.map((item) => {
            const isActive = active(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[0.65rem] font-bold leading-none",
                  isActive ? "text-[var(--wine)]" : "text-[#857b7e]",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                    isActive && "bg-[#fff0c8]",
                  )}
                >
                  <item.icon
                    className="h-[1.15rem] w-[1.15rem] shrink-0"
                    strokeWidth={isActive ? 2.4 : 2}
                    aria-hidden
                  />
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
