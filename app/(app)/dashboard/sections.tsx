import Link from "next/link";
import CategoryChart, {
  type CategorySlice,
} from "@/app/components/charts/category-chart";
import ChartCard, { DataTable } from "@/app/components/charts/chart-card";
import IncomeExpenseChart from "@/app/components/charts/income-expense-chart";
import SpendingTrendChart from "@/app/components/charts/spending-trend-chart";
import { cardClass } from "@/app/components/ui";
import type {
  getCategorySpending,
  getMonthlyTotals,
  getRecentTransactions,
} from "@/app/lib/analytics";
import { formatDay, formatMonth } from "@/app/lib/date-range";
import { formatMoney } from "@/app/lib/format";

// The building blocks of the dashboard. They only render data; all the
// numbers are computed in Postgres (see app/lib/analytics-queries.ts).

export function MonthlyCharts({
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
export function CategoryBreakdown({
  rows,
  period,
}: {
  rows: Awaited<ReturnType<typeof getCategorySpending>>;
  period: string;
}) {
  rows = rows.filter((r) => r.spent > 0);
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

/** Signed difference, e.g. "+$120.00" or "−$45.50". */
const signedMoney = (cents: number) =>
  `${cents > 0 ? "+" : cents < 0 ? "−" : ""}${formatMoney(Math.abs(cents))}`;

/**
 * "▲ 12% vs Nov 1 – Nov 7". The arrow and sign carry the direction;
 * the text stays neutral because "up" is good for income but bad for expenses.
 */
export function Change({
  now,
  before,
  as,
  vs,
}: {
  now: number;
  before: number;
  as: "percent" | "amount";
  vs: string;
}) {
  const diff = now - before;
  let text: string;
  if (as === "amount") {
    text = signedMoney(diff);
  } else if (before === 0) {
    text = now === 0 ? "No change" : "New";
  } else {
    text = `${Math.abs(Math.round((diff / before) * 100))}%`;
  }
  const arrow = diff > 0 ? "▲" : diff < 0 ? "▼" : "";
  const direction = diff > 0 ? "up" : diff < 0 ? "down" : "unchanged";

  return (
    <p className="text-sm text-zinc-600 dark:text-zinc-400">
      <span className="sr-only">{direction} </span>
      {arrow && <span aria-hidden className="mr-1 text-xs">{arrow}</span>}
      <span className="font-medium text-zinc-900 tabular-nums dark:text-zinc-100">{text}</span>{" "}
      {vs}
    </p>
  );
}

/** This period vs the one before, per category, biggest changes first. */
export function PeriodComparison({
  rows,
  totals,
  period,
  prevPeriod,
}: {
  rows: Awaited<ReturnType<typeof getCategorySpending>>;
  totals: { now: number; before: number };
  period: string;
  prevPeriod: string;
}) {
  const sorted = [...rows].sort(
    (a, b) => Math.abs(b.spent - b.prevSpent) - Math.abs(a.spent - a.prevSpent),
  );

  return (
    <section className={`${cardClass} flex flex-col gap-3 p-4`}>
      <header>
        <h2 className="font-semibold">Compared with the previous period</h2>
        <p className="text-sm text-zinc-500">
          Spending, {period} vs {prevPeriod}
        </p>
      </header>
      {sorted.length === 0 ? (
        <p className="py-10 text-center text-zinc-500">No expenses in either period.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="text-zinc-500">
              <tr>
                <th className="py-1.5 font-medium">Category</th>
                <th className="py-1.5 text-right font-medium">Before</th>
                <th className="py-1.5 text-right font-medium">Now</th>
                <th className="py-1.5 text-right font-medium">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {sorted.map((r) => (
                <ComparisonRow key={r.categoryId ?? "none"} name={r.name} before={r.prevSpent} now={r.spent} />
              ))}
            </tbody>
            <tfoot className="border-t-2 border-zinc-200 font-semibold dark:border-zinc-800">
              <ComparisonRow name="Total" before={totals.before} now={totals.now} />
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

function ComparisonRow({ name, before, now }: { name: string; before: number; now: number }) {
  const diff = now - before;
  return (
    <tr>
      <td className="py-1.5">{name}</td>
      <td className="py-1.5 text-right text-zinc-500">{formatMoney(before)}</td>
      <td className="py-1.5 text-right">{formatMoney(now)}</td>
      <td className="py-1.5 text-right whitespace-nowrap">
        {diff !== 0 && (
          <span aria-hidden className="mr-1 text-xs text-zinc-500">
            {diff > 0 ? "▲" : "▼"}
          </span>
        )}
        {diff === 0 ? "—" : signedMoney(diff)}
      </td>
    </tr>
  );
}

export function StatTile({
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

export function RecentTransactions({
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
