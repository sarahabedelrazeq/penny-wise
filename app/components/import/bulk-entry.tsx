"use client";

import type { ColumnMapping, RawRecord } from "@/app/lib/import/mapping";
import { MAX_IMPORT_ROWS } from "@/app/lib/import/csv";
import { parseAmount } from "@/app/lib/import/values";
import { inputClass, labelClass, primaryButton, secondaryButton } from "../ui";

type Account = { id: string; name: string };
type Category = { id: string; name: string; type: "income" | "expense" };

export type Entry = {
  key: number;
  date: string;
  type: "income" | "expense";
  description: string;
  categoryId: string;
  amount: string;
};

let nextKey = 1;
export const blankEntry = (date: string): Entry => ({
  key: nextKey++,
  date,
  type: "expense",
  description: "",
  categoryId: "",
  amount: "",
});

/** How manual rows are read: ISO dates from the date picker, signed amounts. */
export const MANUAL_MAPPING: ColumnMapping = {
  skipLines: 0,
  hasHeader: false,
  date: 0,
  dateOrder: "ymd",
  amountMode: "signed",
  amount: 1,
  debit: null,
  credit: null,
  invertSign: false,
  decimal: "auto",
  description: 2,
  note: null,
  category: 3,
};

const isBlank = (e: Entry) => !e.description.trim() && !e.amount.trim() && !e.categoryId;

/** The filled-in rows, in the shape the file importer produces. */
export function entriesToRecords(entries: Entry[], categories: Category[]): RawRecord[] {
  const name = new Map(categories.map((c) => [c.id, c.name]));
  return entries.flatMap((e, i) => {
    if (isBlank(e)) return [];
    const typed = e.amount.trim();
    const amount = typed.replace(/^[-+−]\s*/, "");
    return [
      {
        line: i + 1,
        date: e.date,
        // The type decides the sign. Unreadable amounts stay as typed, for the error message.
        amount: e.type === "expense" && parseAmount(amount) !== null ? `-${amount}` : amount || typed,
        debit: "",
        credit: "",
        description: e.description.trim(),
        note: "",
        category: (e.categoryId && name.get(e.categoryId)) || "",
      },
    ];
  });
}

/** Type in several transactions at once, then review them like an import. */
export default function BulkEntry({
  entries,
  onChange,
  accounts,
  accountId,
  onAccountChange,
  categories,
  today,
  onReview,
}: {
  entries: Entry[];
  onChange: (next: Entry[]) => void;
  accounts: Account[];
  accountId: string;
  onAccountChange: (id: string) => void;
  categories: Category[];
  today: string;
  onReview: () => void;
}) {
  const filled = entries.filter((e) => !isBlank(e)).length;
  const update = (key: number, patch: Partial<Entry>) =>
    onChange(entries.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  const add = (n: number) =>
    onChange([
      ...entries,
      // New rows start on the date of the last row: statements are usually typed in order.
      ...Array.from({ length: Math.min(n, MAX_IMPORT_ROWS - entries.length) }, () =>
        blankEntry(entries.at(-1)?.date || today),
      ),
    ]);

  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-xs">
        <label htmlFor="manual-account" className={labelClass}>
          Account
        </label>
        <select
          id="manual-account"
          value={accountId}
          onChange={(e) => onAccountChange(e.target.value)}
          className={inputClass}
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="w-10 px-3 py-2 font-medium">#</th>
              <th className="w-40 px-2 py-2 font-medium">Date</th>
              <th className="w-32 px-2 py-2 font-medium">Type</th>
              <th className="px-2 py-2 font-medium">Description</th>
              <th className="w-44 px-2 py-2 font-medium">Category</th>
              <th className="w-32 px-2 py-2 text-right font-medium">Amount</th>
              <th className="w-10 px-2 py-2">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {entries.map((e, i) => {
              const cell = `${inputClass} px-2 py-1.5`;
              const n = i + 1;
              return (
                <tr key={e.key}>
                  <td className="px-3 py-1.5 text-zinc-500 tabular-nums">{n}</td>
                  <td className="px-2 py-1.5">
                    <input
                      type="date"
                      aria-label={`Row ${n} date`}
                      value={e.date}
                      onChange={(ev) => update(e.key, { date: ev.target.value })}
                      className={cell}
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <select
                      aria-label={`Row ${n} type`}
                      value={e.type}
                      // A category belongs to one type, so changing type clears it.
                      onChange={(ev) =>
                        update(e.key, { type: ev.target.value as Entry["type"], categoryId: "" })
                      }
                      className={cell}
                    >
                      <option value="expense">Expense</option>
                      <option value="income">Income</option>
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      aria-label={`Row ${n} description`}
                      value={e.description}
                      maxLength={100}
                      onChange={(ev) => update(e.key, { description: ev.target.value })}
                      className={cell}
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <select
                      aria-label={`Row ${n} category`}
                      value={e.categoryId}
                      onChange={(ev) => update(e.key, { categoryId: ev.target.value })}
                      className={cell}
                    >
                      <option value="">Uncategorized</option>
                      {categories
                        .filter((c) => c.type === e.type)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td className="px-2 py-1.5">
                    <input
                      inputMode="decimal"
                      aria-label={`Row ${n} amount`}
                      placeholder="0.00"
                      value={e.amount}
                      onChange={(ev) => update(e.key, { amount: ev.target.value })}
                      onKeyDown={(ev) => {
                        // Enter on the last row starts a new one.
                        if (ev.key === "Enter" && i === entries.length - 1) {
                          ev.preventDefault();
                          add(1);
                        }
                      }}
                      className={`${cell} text-right font-mono tabular-nums`}
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <button
                      type="button"
                      aria-label={`Remove row ${n}`}
                      disabled={entries.length === 1}
                      onClick={() => onChange(entries.filter((x) => x.key !== e.key))}
                      className="rounded px-2 py-1 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 disabled:invisible dark:hover:bg-zinc-800"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => add(1)}
          disabled={entries.length >= MAX_IMPORT_ROWS}
          className={secondaryButton}
        >
          Add row
        </button>
        <button
          type="button"
          onClick={() => add(5)}
          disabled={entries.length >= MAX_IMPORT_ROWS}
          className={secondaryButton}
        >
          Add 5 rows
        </button>
        <p className="text-sm text-zinc-500">Empty rows are ignored.</p>
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-zinc-200 bg-[var(--background)] py-3 dark:border-zinc-800">
        <button type="button" disabled={filled === 0} onClick={onReview} className={primaryButton}>
          Review {filled > 0 ? `${filled} ${filled === 1 ? "transaction" : "transactions"}` : "transactions"}
        </button>
      </div>
    </div>
  );
}
