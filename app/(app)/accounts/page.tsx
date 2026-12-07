import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import AccountForm from "@/app/components/account-form";
import DeleteButton from "@/app/components/delete-button";
import { cardClass } from "@/app/components/ui";
import { getAccountsWithBalances } from "@/app/lib/dal";
import { formatMoney } from "@/app/lib/format";
import { removeAccount } from "./actions";

export const metadata: Metadata = { title: "Accounts · Penny Wise" };

export default function AccountsPage() {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Accounts</h1>
      <div className={`${cardClass} p-4`}>
        <AccountForm />
      </div>
      <Suspense fallback={<p className="text-zinc-500">Loading accounts…</p>}>
        <AccountsList />
      </Suspense>
    </main>
  );
}

async function AccountsList() {
  const accounts = await getAccountsWithBalances();
  if (accounts.length === 0) {
    return <p className="text-zinc-500">No accounts yet. Add one above.</p>;
  }
  const total = accounts.reduce((sum, a) => sum + a.balanceCents, 0);

  return (
    <section className="flex flex-col gap-3">
      <ul className={`${cardClass} divide-y divide-zinc-200 dark:divide-zinc-800`}>
        {accounts.map((a) => (
          <li key={a.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <Link
                href={`/transactions?account=${a.id}`}
                className="truncate font-medium hover:underline"
              >
                {a.name}
              </Link>
              <p className="text-sm text-zinc-500">
                {a.transactionCount} transaction{a.transactionCount === 1 ? "" : "s"}
              </p>
            </div>
            <span className={`font-mono ${a.balanceCents < 0 ? "text-red-600" : ""}`}>
              {formatMoney(a.balanceCents)}
            </span>
            <DeleteButton
              action={removeAccount.bind(null, a.id)}
              confirmMessage={`Delete “${a.name}”?`}
            />
          </li>
        ))}
      </ul>
      <p className="text-right font-semibold">Total: {formatMoney(total)}</p>
      <p className="text-sm text-zinc-500">
        To set a starting balance, add an Income transaction to the account.
        Transfers move money between accounts without changing the total.
      </p>
    </section>
  );
}
