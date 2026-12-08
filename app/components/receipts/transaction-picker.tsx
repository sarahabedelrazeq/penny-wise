import Form from "next/form";
import Link from "next/link";
import { linkReceiptAction } from "@/app/(app)/receipts/actions";
import { formatDay } from "@/app/lib/date-range";
import { formatMoney } from "@/app/lib/format";
import type { TransactionOption } from "@/app/lib/receipts/service";
import { inputClass, secondaryButton } from "../ui";

const smallButton =
  "rounded-lg border border-zinc-300 px-3 py-1 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800";

/** One transaction, as a line: what, when, where, how much. */
export function TransactionLine({ tx }: { tx: TransactionOption }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="truncate font-medium">{tx.description ?? (tx.type === "transfer" ? "Transfer" : "No description")}</p>
      <p className="truncate text-sm text-zinc-500">
        {formatDay(tx.occurredOn)} · {tx.accountName} ·{" "}
        <span className="font-mono">
          {tx.type === "income" ? "+" : tx.type === "expense" ? "−" : "⇄ "}
          {formatMoney(tx.amountCents)}
        </span>
      </p>
    </div>
  );
}

/** Shows the linked transaction with a way to unlink it. */
export function LinkedTransaction({ receiptId, tx }: { receiptId: string; tx: TransactionOption }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <TransactionLine tx={tx} />
      <Link href={`/transactions/${tx.id}/edit`} className={smallButton}>
        Open
      </Link>
      <form action={linkReceiptAction.bind(null, receiptId, null)}>
        <button type="submit" className={smallButton}>
          Unlink
        </button>
      </form>
    </div>
  );
}

/** Suggested and searchable transactions to link the receipt to. */
export function TransactionPicker({
  receiptId,
  matches,
  others,
  q,
}: {
  receiptId: string;
  matches: TransactionOption[];
  others: TransactionOption[];
  q: string;
}) {
  return (
    <div className="flex flex-col gap-4">
      {matches.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-medium">Same total as this bill</h3>
          <Options receiptId={receiptId} options={matches} />
        </div>
      )}
      <div>
        <Form action={`/receipts/${receiptId}`} replace scroll={false} className="mb-2 flex gap-2">
          <label htmlFor="q" className="sr-only">
            Search transactions
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Search by description or note"
            className={inputClass}
          />
          <button type="submit" className={secondaryButton}>
            Search
          </button>
        </Form>
        {others.length > 0 ? (
          <>
            <h3 className="mb-1 text-sm font-medium">{q ? `Matching “${q}”` : "Recent transactions"}</h3>
            <Options receiptId={receiptId} options={others} />
          </>
        ) : (
          <p className="text-sm text-zinc-500">{q ? "No transactions match." : "No transactions yet."}</p>
        )}
      </div>
    </div>
  );
}

function Options({ receiptId, options }: { receiptId: string; options: TransactionOption[] }) {
  return (
    <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {options.map((tx) => (
        <li key={tx.id} className="flex items-center gap-3 px-3 py-2">
          <TransactionLine tx={tx} />
          <form action={linkReceiptAction.bind(null, receiptId, tx.id)}>
            <button type="submit" className={smallButton}>
              Link
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}
