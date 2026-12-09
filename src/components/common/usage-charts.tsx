"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type DailyBarSeries = { key: string; label: string; color: string };

function shortDay(day: string) {
  const d = new Date(`${day}T00:00:00+05:30`);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

/** Stacked daily bars (e.g. successful / failed / pending payments, or verified / not used OTPs). */
export function DailyStackedBars({
  data,
  series,
  height = 260,
}: {
  data: Array<Record<string, number | string | null>>;
  series: DailyBarSeries[];
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ left: 0, right: 8, top: 12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#eadfda" strokeDasharray="4 4" />
          <XAxis
            dataKey="day"
            tickFormatter={(value) => shortDay(String(value))}
            tick={{ fontSize: 11, fill: "#7c7072" }}
            axisLine={false}
            tickLine={false}
            minTickGap={18}
          />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#7c7072" }} axisLine={false} tickLine={false} width={34} />
          <Tooltip
            cursor={{ fill: "rgba(115,3,33,0.05)" }}
            labelFormatter={(value) => shortDay(String(value))}
            contentStyle={{ borderRadius: 12, borderColor: "#eadfda", fontSize: 12 }}
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
          {series.map((item, index) => (
            <Bar
              key={item.key}
              dataKey={item.key}
              name={item.label}
              stackId="day"
              fill={item.color}
              radius={index === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
              maxBarSize={22}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** "86.4%" or an em dash when there is nothing to divide. */
export function percent(value: number | null | undefined) {
  return value == null ? "—" : `${value}%`;
}
