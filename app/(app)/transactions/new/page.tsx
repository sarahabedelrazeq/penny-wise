import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import TransactionForm from "@/app/components/transaction-form";
import { cardClass } from "@/app/components/ui";
import { getAccounts, getCategories } from "@/app/lib/dal";
import { saveTransaction } from "../actions";

export const metadata: Metadata = { title: "New transaction · Penny Wise" };

export default function NewTransactionPage() {
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">New transaction</h1>
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <NewTransaction />
      </Suspense>
    </main>
  );
}

async function NewTransaction() {
  const [accounts, categories] = await Promise.all([
    getAccounts(),
    getCategories(),
  ]);

  if (accounts.length === 0) {
    return (
      <p>
        You need an account first.{" "}
        <Link href="/accounts" className="underline">
          Add one
        </Link>
        .
      </p>
    );
  }

  // Read after the data above so the page isn't prerendered with a stale date.
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className={`${cardClass} p-4`}>
      <TransactionForm
        action={saveTransaction.bind(null, null)}
        accounts={accounts}
        categories={categories}
        initial={{ type: "expense", occurredOn: today }}
        submitLabel="Add transaction"
      />
    </div>
  );
}
