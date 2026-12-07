"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMonth } from "@/app/lib/date-range";
import { formatMoney, formatMoneyCompact } from "@/app/lib/format";
import ChartTooltip from "./chart-tooltip";
import { niceTicks } from "./nice-ticks";

type Month = { month: string; expense: number };

/** One line: expenses per month, with the monthly average as a dashed rule. */
export default function SpendingTrendChart({
  data,
  average,
}: {
  data: Month[];
  average: number;
}) {
  const ticks = niceTicks(Math.max(...data.map((m) => m.expense)));
  return (
    <LineChart
      responsive
      data={data}
      margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
      style={{ width: "100%", height: 260 }}
      accessibilityLayer
    >
      <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
      <XAxis
        dataKey="month"
        tickFormatter={(m: string) => formatMonth(m)}
        tickLine={false}
        axisLine={false}
        tick={{ fill: "var(--viz-axis)", fontSize: 12 }}
        padding={{ left: 12, right: 12 }}
      />
      <YAxis
        width={56}
        ticks={ticks}
        domain={[0, ticks.at(-1)!]}
        tickFormatter={(v: number) => formatMoneyCompact(v)}
        tickLine={false}
        axisLine={false}
        tick={{ fill: "var(--viz-axis)", fontSize: 12 }}
      />
      <ReferenceLine
        y={average}
        stroke="var(--viz-axis)"
        strokeDasharray="4 4"
        label={{
          value: `avg ${formatMoneyCompact(average)}`,
          position: "insideBottomLeft",
          fill: "var(--viz-axis)",
          fontSize: 12,
        }}
      />
      <Tooltip
        cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
        content={({ active, payload, label }) => {
          if (!active || !payload?.length) return null;
          const m = payload[0].payload as Month;
          return (
            <ChartTooltip
              title={formatMonth(String(label), true)}
              rows={[
                { label: "Spent", value: formatMoney(m.expense), color: "var(--viz-expense)" },
                { label: "vs average", value: `${m.expense >= average ? "+" : "−"}${formatMoney(Math.abs(m.expense - average))}` },
              ]}
            />
          );
        }}
      />
      <Line
        dataKey="expense"
        name="Expenses"
        type="linear"
        stroke="var(--viz-expense)"
        strokeWidth={2}
        dot={{ r: 4, strokeWidth: 2, stroke: "var(--background)", fill: "var(--viz-expense)" }}
        activeDot={{ r: 6, strokeWidth: 2, stroke: "var(--background)" }}
      />
    </LineChart>
  );
}
