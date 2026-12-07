"use client";

import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { formatMonth } from "@/app/lib/date-range";
import { formatMoney, formatMoneyCompact } from "@/app/lib/format";
import ChartTooltip from "./chart-tooltip";
import { niceTicks } from "./nice-ticks";

type Month = { month: string; income: number; expense: number };

/** Grouped bars: income vs expenses per month (values in cents). */
export default function IncomeExpenseChart({ data }: { data: Month[] }) {
  const ticks = niceTicks(Math.max(...data.map((m) => Math.max(m.income, m.expense))));
  return (
    <BarChart
      responsive
      data={data}
      barGap={2}
      barCategoryGap="24%"
      margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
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
      <Tooltip
        cursor={{ fill: "var(--viz-cursor)" }}
        content={({ active, payload, label }) => {
          if (!active || !payload?.length) return null;
          const m = payload[0].payload as Month;
          return (
            <ChartTooltip
              title={formatMonth(String(label), true)}
              rows={[
                { label: "Income", value: formatMoney(m.income), color: "var(--viz-income)" },
                { label: "Expenses", value: formatMoney(m.expense), color: "var(--viz-expense)" },
                { label: "Net", value: formatMoney(m.income - m.expense) },
              ]}
            />
          );
        }}
      />
      <Bar dataKey="income" name="Income" fill="var(--viz-income)" radius={[4, 4, 0, 0]} maxBarSize={28} />
      <Bar dataKey="expense" name="Expenses" fill="var(--viz-expense)" radius={[4, 4, 0, 0]} maxBarSize={28} />
    </BarChart>
  );
}
