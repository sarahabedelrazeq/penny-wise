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
  const { rows } = await getTransactions();

  return (
    <>
      {rows.length === 0 ? (
        <p className="text-zinc-500">No transactions yet. Add your first one!</p>
      ) : (
        <ul className={`${cardClass} divide-y divide-zinc-200 dark:divide-zinc-800`}>
          {rows.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-4 py-3">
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
