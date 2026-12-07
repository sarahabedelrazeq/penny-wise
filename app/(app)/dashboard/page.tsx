import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import CategoryChart, {
  type CategorySlice,
} from "@/app/components/charts/category-chart";
import ChartCard, { DataTable } from "@/app/components/charts/chart-card";
import IncomeExpenseChart from "@/app/components/charts/income-expense-chart";
import SpendingTrendChart from "@/app/components/charts/spending-trend-chart";
import RangePicker from "@/app/components/range-picker";
import { cardClass } from "@/app/components/ui";
import {
  getCategorySpending,
  getMonthlyTotals,
  getOverview,
  getRecentTransactions,
} from "@/app/lib/analytics";
import {
  formatDay,
  formatMonth,
  formatRange,
  resolveRange,
} from "@/app/lib/date-range";
import { formatMoney } from "@/app/lib/format";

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
  const period = formatRange(range.from, range.to);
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
          hint={`All accounts on ${formatDay(range.to)}`}
        />
        <StatTile label="Income" value={formatMoney(overview.income)} hint={period} />
        <StatTile label="Expenses" value={formatMoney(overview.expense)} hint={period} />
        <StatTile
          label="Net savings"
          value={formatMoney(overview.net)}
          hint={savingsRate === null ? "No income yet" : `${savingsRate}% of income`}
        />
      </section>

      <MonthlyCharts monthly={monthly} />

      <CategoryBreakdown rows={byCategory} period={period} />

      <RecentTransactions rows={recent} />
    </>
  );
}

function MonthlyCharts({
  monthly,
}: {
  monthly: Awaited<ReturnType<typeof getMonthlyTotals>>;
}) {
  const window = `${formatMonth(monthly[0].month, true)} – ${formatMonth(monthly.at(-1)!.month, true)}`;
  const hasData = monthly.some((m) => m.income > 0 || m.expense > 0);
  const average = Math.round(
    monthly.reduce((sum, m) => sum + m.expense, 0) / monthly.length,
  );
  const empty = <p className="py-16 text-center text-zinc-500">No income or expenses in these months yet.</p>;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ChartCard
        title="Income vs expenses"
        subtitle={window}
        legend={[
          { label: "Income", color: "var(--viz-income)" },
          { label: "Expenses", color: "var(--viz-expense)" },
        ]}
        table={
          <DataTable
            head={["Month", "Income", "Expenses", "Net"]}
            rows={monthly.map((m) => [
              formatMonth(m.month, true),
              formatMoney(m.income),
              formatMoney(m.expense),
              formatMoney(m.income - m.expense),
            ])}
          />
        }
      >
        {hasData ? <IncomeExpenseChart data={monthly} /> : empty}
      </ChartCard>

      <ChartCard
        title="Monthly spending"
        subtitle={`${window} · dashed line is the average (${formatMoney(average)})`}
        table={
          <DataTable
            head={["Month", "Spent"]}
            rows={monthly.map((m) => [formatMonth(m.month, true), formatMoney(m.expense)])}
          />
        }
      >
        {hasData ? <SpendingTrendChart data={monthly} average={average} /> : empty}
      </ChartCard>
    </div>
  );
}

const TOP_CATEGORIES = 7;

/** Spending by category; anything past the top 7 is folded into "Other". */
function CategoryBreakdown({
  rows,
  period,
}: {
  rows: Awaited<ReturnType<typeof getCategorySpending>>;
  period: string;
}) {
  const total = rows.reduce((sum, r) => sum + r.spent, 0);
  const top = rows.slice(0, TOP_CATEGORIES);
  const rest = rows.slice(TOP_CATEGORIES);
  const slices: CategorySlice[] = top.map((r) => ({
    name: r.name,
    spent: r.spent,
    share: total ? r.spent / total : 0,
  }));
  if (rest.length) {
    const spent = rest.reduce((sum, r) => sum + r.spent, 0);
    slices.push({ name: `Other (${rest.length})`, spent, share: spent / total });
  }

  return (
    <ChartCard
      title="Spending by category"
      subtitle={`${period} · ${formatMoney(total)} total`}
      table={
        <DataTable
          head={["Category", "Spent", "Share"]}
          rows={rows.map((r) => [
            r.name,
            formatMoney(r.spent),
            `${total ? Math.round((r.spent / total) * 100) : 0}%`,
          ])}
        />
      }
    >
      {total > 0 ? (
        <CategoryChart data={slices} />
      ) : (
        <p className="py-10 text-center text-zinc-500">No expenses in this period.</p>
      )}
    </ChartCard>
  );
}

function StatTile({
  label,
  value,
  hint,
  children,
}: {
  label: string;
  value: string;
  hint: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`${cardClass} flex flex-col gap-1 p-4`}>
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-sm text-zinc-500">{hint}</p>
      {children}
    </div>
  );
}

function RecentTransactions({
  rows,
}: {
  rows: Awaited<ReturnType<typeof getRecentTransactions>>;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Recent transactions</h2>
        <Link href="/transactions" className="text-sm underline">
          View all
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="text-zinc-500">
          No transactions yet.{" "}
          <Link href="/transactions/new" className="underline">
            Add your first one
          </Link>
          .
        </p>
      ) : (
        <ul className={`${cardClass} divide-y divide-zinc-200 dark:divide-zinc-800`}>
          {rows.map((t) => (
            <li key={t.id}>
              <Link
                href={`/transactions/${t.id}/edit`}
                className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {t.description ||
                      (t.type === "transfer" ? "Transfer" : (t.categoryName ?? "Uncategorized"))}
                  </p>
                  <p className="truncate text-sm text-zinc-500">
                    {formatDay(t.occurredOn)} · {t.accountName}
                  </p>
                </div>
                <span className="font-mono tabular-nums">
                  {t.type === "income" ? "+" : t.type === "expense" ? "−" : "⇄ "}
                  {formatMoney(t.amountCents)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
