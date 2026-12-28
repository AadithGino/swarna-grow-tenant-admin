"use client";

import { useState } from "react";
import { Cpu, HardDrive, MemoryStick, RefreshCcw, Server } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, StatCard, Surface } from "@/src/components/common/page-parts";
import { PageSkeleton, QueryError } from "@/src/components/common/query-state";
import { StatusBadge } from "@/src/components/common/status-badge";
import { useGetPlatformServerStatusQuery } from "@/src/store/api/platform-api";

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 || unit === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}

function formatUptime(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function usageTone(percent: number | null | undefined): "green" | "gold" | "red" {
  if (percent == null) return "gold";
  if (percent >= 90) return "red";
  if (percent >= 75) return "gold";
  return "green";
}

function LogBlock({ title, lines }: { title: string; lines: string[] }) {
  return (
    <Surface className="overflow-hidden">
      <div className="border-b border-[#eadfd6] px-4 py-3 text-sm font-semibold text-[#3b2a2e]">{title}</div>
      <pre className="max-h-72 overflow-auto bg-[#1c1416] px-4 py-3 text-[0.72rem] leading-5 text-[#f4e8e4]">
        {lines.length ? lines.join("\n") : "No log lines yet."}
      </pre>
    </Surface>
  );
}

export function PlatformServerPage() {
  const [lines, setLines] = useState(80);
  const status = useGetPlatformServerStatusQuery({ lines }, { pollingInterval: 15_000 });

  if (status.isLoading) return <PageSkeleton />;
  if (status.isError || !status.data) {
    return <QueryError error={status.error} onRetry={() => status.refetch()} />;
  }

  const data = status.data;
  const memory = data.host.memory;
  const disk = data.host.disk;
  const cpu = data.host.cpu;

  return (
    <>
      <PageHeader
        eyebrow="Reliability operations"
        title="Server"
        description="Live health, storage, memory, CPU and recent logs for the SwarnaGrow API and worker."
        actions={
          <div className="flex items-center gap-2">
            <select
              className="h-9 rounded-md border border-[#eadfd6] bg-white px-2 text-sm"
              value={lines}
              onChange={(event) => setLines(Number(event.target.value))}
              aria-label="Log lines"
            >
              <option value={40}>40 lines</option>
              <option value={80}>80 lines</option>
              <option value={200}>200 lines</option>
            </select>
            <Button variant="outline" onClick={() => status.refetch()} disabled={status.isFetching}>
              <RefreshCcw className={status.isFetching ? "animate-spin" : ""} />
              Refresh
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Server}
          label="API health"
          value={data.health.ready ? "Ready" : "Not ready"}
          detail={`DB ${data.health.database} · Queue ${data.health.queue} · Workers ${data.health.workers}`}
          tone={data.health.ready ? "green" : "red"}
        />
        <StatCard
          icon={Cpu}
          label="CPU"
          value={cpu.usagePercent == null ? "—" : `${cpu.usagePercent}%`}
          detail={`${cpu.cores} cores · load ${cpu.load1.toFixed(2)}${cpu.sampleMs ? ` · last ${Math.round(cpu.sampleMs / 1000)}s` : ""}`}
          tone={usageTone(cpu.usagePercent)}
        />
        <StatCard
          icon={MemoryStick}
          label="Memory"
          value={memory.usedPercent == null ? "—" : `${memory.usedPercent}%`}
          detail={`${formatBytes(memory.usedBytes)} used · ${formatBytes(memory.availableBytes ?? memory.freeBytes)} available`}
          tone={usageTone(memory.usedPercent)}
        />
        <StatCard
          icon={HardDrive}
          label="Storage"
          value={disk.usedPercent == null ? "—" : `${disk.usedPercent}%`}
          detail={`${formatBytes(disk.freeBytes)} free of ${formatBytes(disk.totalBytes)}`}
          tone={usageTone(disk.usedPercent)}
        />
      </div>

      <Surface className="mt-5 overflow-hidden">
        <div className="border-b border-[#eadfd6] px-4 py-3 text-sm font-semibold text-[#3b2a2e]">
          Processes on {data.host.hostname} · checked {new Date(data.checkedAt).toLocaleString("en-IN")}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#faf6f3] text-xs uppercase tracking-wide text-[#8a6f74]">
              <tr>
                <th className="px-4 py-2 font-semibold">Process</th>
                <th className="px-4 py-2 font-semibold">Status</th>
                <th className="px-4 py-2 font-semibold">CPU</th>
                <th className="px-4 py-2 font-semibold">Memory</th>
                <th className="px-4 py-2 font-semibold">Restarts</th>
                <th className="px-4 py-2 font-semibold">Uptime</th>
              </tr>
            </thead>
            <tbody>
              {data.processes.map((process) => (
                <tr key={process.name} className="border-t border-[#f0e6e0]">
                  <td className="px-4 py-3 font-medium text-[#3b2a2e]">{process.name}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={process.status} tone={process.status === "online" ? "green" : "red"} />
                  </td>
                  <td className="px-4 py-3">{process.cpuPercent == null ? "—" : `${process.cpuPercent}%`}</td>
                  <td className="px-4 py-3">{formatBytes(process.memoryBytes)}</td>
                  <td className="px-4 py-3">{process.restarts ?? "—"}</td>
                  <td className="px-4 py-3">{formatUptime(process.uptimeSeconds)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Surface>

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <LogBlock title="API output" lines={data.logs["swarnagrow-api"]?.out ?? []} />
        <LogBlock title="API errors" lines={data.logs["swarnagrow-api"]?.error ?? []} />
        <LogBlock title="Worker output" lines={data.logs["swarnagrow-worker"]?.out ?? []} />
        <LogBlock title="Worker errors" lines={data.logs["swarnagrow-worker"]?.error ?? []} />
      </div>
    </>
  );
}
