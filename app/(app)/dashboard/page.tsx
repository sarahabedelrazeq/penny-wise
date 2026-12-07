import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import RangePicker from "@/app/components/range-picker";
import {
  getCategorySpending,
  getMonthlyTotals,
  getOverview,
  getRecentTransactions,
} from "@/app/lib/analytics";
import { formatDay, formatRange, resolveRange } from "@/app/lib/date-range";
import { formatMoney } from "@/app/lib/format";
import {
  CategoryBreakdown,
  Change,
  MonthlyCharts,
  PeriodComparison,
  RecentTransactions,
  StatTile,
} from "./sections";

export const metadata: Metadata = { title: "Dashboard · Penny Wise" };

export default function DashboardPage({
  searchParams,
}: PageProps<"/dashboard">) {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <Suspense fallback={<p className="text-zinc-500">Crunching your numbers…</p>}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  await connection(); // "today" must be read per request, not at build time
  const today = new Date().toISOString().slice(0, 10);
  const range = resolveRange(params, today);

  const [overview, monthly, byCategory, recent] = await Promise.all([
    getOverview(range),
    getMonthlyTotals(range),
    getCategorySpending(range),
    getRecentTransactions(),
  ]);
  // Short labels leave out this year: "Dec 1–7" vs "Nov 1–7".
  const year = range.to.slice(0, 4);
  const period = formatRange(range.from, range.to);
  const shortPeriod = formatRange(range.from, range.to, year);
  const prevPeriod = formatRange(range.prevFrom, range.prevTo, year);
  const { prev } = overview;
  const savingsRate =
    overview.income > 0 ? Math.round((overview.net / overview.income) * 100) : null;

  return (
    <>
      <section className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-zinc-500">{period}</p>
        <RangePicker key={`${range.key}:${range.from}:${range.to}`} range={range.key} from={range.from} to={range.to} />
      </section>

      <section aria-label="Overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Total balance"
          value={formatMoney(overview.balance)}
          hint={`All accounts, ${formatDay(range.to, year)}`}
        >
          <Change now={overview.balance} before={prev.balance} as="amount" vs={`since ${formatDay(range.prevTo, year)}`} />
        </StatTile>
        <StatTile label="Income" value={formatMoney(overview.income)} hint={shortPeriod}>
          <Change now={overview.income} before={prev.income} as="percent" vs={`vs ${prevPeriod}`} />
        </StatTile>
        <StatTile label="Expenses" value={formatMoney(overview.expense)} hint={shortPeriod}>
          <Change now={overview.expense} before={prev.expense} as="percent" vs={`vs ${prevPeriod}`} />
        </StatTile>
        <StatTile
          label="Net savings"
          value={formatMoney(overview.net)}
          hint={savingsRate === null ? "No income yet" : `${savingsRate}% of income`}
        >
          <Change now={overview.net} before={prev.net} as="amount" vs={`vs ${prevPeriod}`} />
        </StatTile>
      </section>

      <MonthlyCharts monthly={monthly} />

      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryBreakdown rows={byCategory} period={period} />
        <PeriodComparison
          rows={byCategory}
          totals={{ now: overview.expense, before: prev.expense }}
          period={shortPeriod}
          prevPeriod={prevPeriod}
        />
      </div>

      <RecentTransactions rows={recent} />
    </>
  );
}
