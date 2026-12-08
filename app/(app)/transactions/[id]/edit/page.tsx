import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import DeleteButton from "@/app/components/delete-button";
import TransactionReceipts from "@/app/components/receipts/transaction-receipts";
import TransactionForm from "@/app/components/transaction-form";
import { cardClass } from "@/app/components/ui";
import {
  getAccounts,
  getCategories,
  getTransaction,
  getTransactionReceipts,
} from "@/app/lib/dal";
import { centsToInput } from "@/app/lib/format";
import { removeTransaction, saveTransaction } from "../../actions";

export const metadata: Metadata = { title: "Edit transaction · Penny Wise" };

export default function EditTransactionPage({
  params,
}: PageProps<"/transactions/[id]/edit">) {
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Edit transaction</h1>
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <EditTransaction params={params} />
      </Suspense>
    </main>
  );
}

async function EditTransaction({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [tx, accounts, categories, receipts] = await Promise.all([
    getTransaction(id),
    getAccounts(),
    getCategories(),
    getTransactionReceipts(id),
  ]);
  if (!tx) notFound();

  return (
    <>
      <div className={`${cardClass} p-4`}>
        <TransactionForm
          action={saveTransaction.bind(null, tx.id)}
          accounts={accounts}
          categories={categories}
          initial={{
            type: tx.type,
            amount: centsToInput(tx.amountCents),
            accountId: tx.accountId,
            toAccountId: tx.toAccountId ?? "",
            categoryId: tx.categoryId ?? "",
            occurredOn: tx.occurredOn,
            description: tx.description ?? "",
            note: tx.note ?? "",
          }}
          submitLabel="Save changes"
        />
      </div>
      <TransactionReceipts
        transactionId={tx.id}
        attached={receipts.attached}
        unlinked={receipts.unlinked}
      />
      <div className="flex justify-end">
        <DeleteButton
          action={removeTransaction.bind(null, tx.id)}
          label="Delete transaction"
          confirmMessage={
            receipts.attached.length
              ? "Delete this transaction? Its receipts are kept in Receipts, unlinked. This can’t be undone."
              : "Delete this transaction? This can’t be undone."
          }
          className="rounded-lg border border-red-300 px-4 py-2 text-sm text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950"
        />
      </div>
    </>
  );
}
