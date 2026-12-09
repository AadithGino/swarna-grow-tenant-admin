"use client";

import Link from "next/link";
import { CheckCircle2, Circle, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Surface } from "@/src/components/common/page-parts";
import { useAppSelector } from "@/src/store/hooks";
import { useTours } from "@/src/components/tour/tour-provider";
import { tourForSetupTask } from "@/src/lib/tours/registry";
import { RatesWorkspaceHub } from "@/src/components/dashboard/rates-workspace-hub";
import { useSavingsSchemesEnabled } from "@/src/lib/savings-schemes-enabled";

const SCHEME_SETUP_KEYS = new Set(["GOLD_RATE", "SCHEME_PLAN", "FIRST_ENROLLMENT", "CREATE_PLAN"]);

export function SetupChecklist() {
  const session = useAppSelector((s) => s.session.session);
  const { schemesEnabled } = useSavingsSchemesEnabled();
  const { start, canRun } = useTours();
  const tasks = (session?.setupTasks ?? []).filter((task) => {
    if (schemesEnabled) return true;
    if (SCHEME_SETUP_KEYS.has(String(task.key))) return false;
    const href = String(task.href ?? "");
    return !["/schemes", "/gold-rates", "/enrollments", "/collections", "/dues", "/maturity"].some(
      (path) => href === path || href.startsWith(`${path}/`),
    );
  });
  if (!tasks.length || session?.setupComplete) return null;
  const done = tasks.filter((t) => t.completed).length;
  const ratesIncomplete = tasks.some(
    (t) => !t.completed && ["GOLD_RATE", "STORE_GOLD_RATE", "DM_RATES"].includes(String(t.key)),
  );
  return (
    <div data-tour="setup-checklist" className="space-y-6">
    <Surface
      title="Complete your setup"
      description={`${done} of ${tasks.length} tasks done — finish these before day-to-day operations.`}
      className="border-[#eadbb5] bg-[#fffdf8]"
    >
      <ul className="divide-y">
        {tasks.map((task) => (
          <li
            key={task.key}
            className="flex items-center justify-between gap-4 px-5 py-4"
          >
            <div className="flex items-start gap-3">
              {task.completed ? (
                <CheckCircle2 className="mt-0.5 size-5 text-emerald-600" />
              ) : (
                <Circle className="mt-0.5 size-5 text-muted-foreground" />
              )}
              <span className={task.completed ? "text-muted-foreground line-through" : "font-medium"}>
                {task.label}
              </span>
            </div>
            {!task.completed ? (
              <div className="flex shrink-0 items-center gap-2">
                {(() => {
                  const guide = tourForSetupTask(task.key);
                  return guide && canRun(guide.id) ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-[var(--wine)]"
                      onClick={() => start(guide.id, "checklist")}
                    >
                      <PlayCircle />
                      Show me
                    </Button>
                  ) : null;
                })()}
                <Button size="sm" variant="outline" asChild>
                  <Link href={task.href}>Open</Link>
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </Surface>
    {ratesIncomplete ? <RatesWorkspaceHub /> : null}
    </div>
  );
}
