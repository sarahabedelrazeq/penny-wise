"use client";

import { Bar, BarChart, LabelList, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@/app/lib/format";
import ChartTooltip from "./chart-tooltip";

export type CategorySlice = { name: string; spent: number; share: number };

const ROW_HEIGHT = 36;
const pct = (share: number) => `${Math.round(share * 100)}%`;

/** Horizontal bars, largest category first. One series, so one color. */
export default function CategoryChart({ data }: { data: CategorySlice[] }) {
  return (
    <BarChart
      responsive
      layout="vertical"
      data={data}
      margin={{ top: 0, right: 96, bottom: 0, left: 0 }}
      style={{ width: "100%", height: data.length * ROW_HEIGHT + 8 }}
      accessibilityLayer
    >
      <XAxis type="number" hide domain={[0, "dataMax"]} />
      <YAxis
        type="category"
        dataKey="name"
        width={112}
        tickLine={false}
        axisLine={false}
        tick={{ fill: "var(--viz-axis)", fontSize: 13 }}
      />
      <Tooltip
        cursor={{ fill: "var(--viz-cursor)" }}
        content={({ active, payload }) => {
          if (!active || !payload?.length) return null;
          const c = payload[0].payload as CategorySlice;
          return (
            <ChartTooltip
              title={c.name}
              rows={[
                { label: "Spent", value: formatMoney(c.spent), color: "var(--viz-expense)" },
                { label: "Share of spending", value: pct(c.share) },
              ]}
            />
          );
        }}
      />
      <Bar
        dataKey="spent"
        name="Spent"
        fill="var(--viz-expense)"
        radius={[0, 4, 4, 0]}
        barSize={18}
      >
        <LabelList
          dataKey="spent"
          position="right"
          offset={8}
          fill="var(--viz-axis)"
          fontSize={12}
          formatter={(v) => formatMoney(Number(v))}
        />
      </Bar>
    </BarChart>
  );
}
