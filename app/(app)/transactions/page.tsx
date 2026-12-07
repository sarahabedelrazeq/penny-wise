import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cardClass, primaryButton } from "@/app/components/ui";
import { getTransactions } from "@/app/lib/dal";
import { formatMoney } from "@/app/lib/format";

export const metadata: Metadata = { title: "Transactions · Penny Wise" };

export default function TransactionsPage() {
  return (
    <main className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Transactions</h1>
        <Link href="/transactions/new" className={primaryButton}>
          + New
        </Link>
      </div>
      <Suspense fallback={<p className="text-zinc-500">Loading your money…</p>}>
        <TransactionsView />
      </Suspense>
    </main>
  );
}

async function TransactionsView() {
  const { rows, income, expense } = await getTransactions();

  return (
    <>
      <section className="grid grid-cols-3 gap-3">
        <Stat label="Income" value={formatMoney(income)} tone="text-green-600" />
        <Stat label="Expenses" value={formatMoney(expense)} tone="text-red-600" />
        <Stat label="Net" value={formatMoney(income - expense)} />
      </section>

      {rows.length === 0 ? (
        <p className="text-zinc-500">No transactions yet. Add your first one!</p>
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
                      {t.description || (t.categoryName ?? "Uncategorized")}
                    </p>
                    <p className="truncate text-sm text-zinc-500">
                      {t.occurredOn} · {t.accountName} ·{" "}
                      {t.categoryName ?? "Uncategorized"}
                      {t.note ? ` · ${t.note}` : ""}
                    </p>
                  </div>
                  <Amount type={t.type} cents={t.amountCents} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Amount({ type, cents }: { type: string; cents: number }) {
  const income = type === "income";
  return (
    <span className={`font-mono ${income ? "text-green-600" : "text-red-600"}`}>
      {income ? "+" : "−"}
      {formatMoney(cents)}
    </span>
  );
}

function Stat({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className={`${cardClass} p-4`}>
      <p className="text-sm text-zinc-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold sm:text-xl ${tone}`}>{value}</p>
    </div>
  );
}
