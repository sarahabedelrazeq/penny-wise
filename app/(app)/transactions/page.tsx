import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import {
  cardClass,
  inputClass,
  labelClass,
  primaryButton,
  secondaryButton,
} from "@/app/components/ui";
import {
  getAccounts,
  getCategories,
  getTransactionsPage,
} from "@/app/lib/dal";
import { formatMoney } from "@/app/lib/format";
import { parseFilters, type Filters } from "@/app/lib/schemas";

export const metadata: Metadata = { title: "Transactions · Penny Wise" };

export default function TransactionsPage({
  searchParams,
}: PageProps<"/transactions">) {
  return (
    <main className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Transactions</h1>
        <Link href="/transactions/new" className={primaryButton}>
          + New
        </Link>
      </div>
      <Suspense fallback={<p className="text-zinc-500">Loading your money…</p>}>
        <TransactionsView searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function TransactionsView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseFilters(await searchParams);
  const [result, accounts, categories] = await Promise.all([
    getTransactionsPage(filters),
    getAccounts(),
    getCategories(),
  ]);
  const isFiltered = Object.entries(filters).some(
    ([k, v]) => k !== "page" && v,
  );

  return (
    <>
      <section className="grid grid-cols-3 gap-3">
        <Stat label="Income" value={formatMoney(result.income)} tone="text-green-600" />
        <Stat label="Expenses" value={formatMoney(result.expense)} tone="text-red-600" />
        <Stat label="Net" value={formatMoney(result.income - result.expense)} />
      </section>
      <p className="-mt-3 text-sm text-zinc-500">
        {isFiltered ? "Totals for the filtered results." : "Totals for all time."}{" "}
        Transfers aren’t counted.
      </p>

      <FiltersForm
        filters={filters}
        accounts={accounts}
        categories={categories}
        isFiltered={isFiltered}
      />

      <section className="flex flex-col gap-3">
        {result.rows.length === 0 ? (
          <p className="text-zinc-500">
            {isFiltered
              ? "No transactions match these filters."
              : "No transactions yet. Add your first one!"}
          </p>
        ) : (
          <ul className={`${cardClass} divide-y divide-zinc-200 dark:divide-zinc-800`}>
            {result.rows.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/transactions/${t.id}/edit`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {t.description ||
                        (t.type === "transfer"
                          ? "Transfer"
                          : (t.categoryName ?? "Uncategorized"))}
                    </p>
                    <p className="truncate text-sm text-zinc-500">
                      {t.occurredOn} ·{" "}
                      {t.type === "transfer"
                        ? `${t.accountName} → ${t.toAccountName}`
                        : `${t.accountName} · ${t.categoryName ?? "Uncategorized"}`}
                      {t.note ? ` · ${t.note}` : ""}
                    </p>
                  </div>
                  {t.receiptCount > 0 && <ReceiptCount count={t.receiptCount} />}
                  <Amount type={t.type} cents={t.amountCents} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pagination
          filters={filters}
          page={result.page}
          pageCount={result.pageCount}
          total={result.total}
        />
      </section>
    </>
  );
}

function Amount({ type, cents }: { type: string; cents: number }) {
  if (type === "transfer") {
    return <span className="font-mono text-zinc-500">⇄ {formatMoney(cents)}</span>;
  }
  const income = type === "income";
  return (
    <span className={`font-mono ${income ? "text-green-600" : "text-red-600"}`}>
      {income ? "+" : "−"}
      {formatMoney(cents)}
    </span>
  );
}

function FiltersForm({
  filters,
  accounts,
  categories,
  isFiltered,
}: {
  filters: Filters;
  accounts: { id: string; name: string }[];
  categories: { id: string; name: string; type: string }[];
  isFiltered: boolean;
}) {
  return (
    // `key` resets the inputs when the URL changes (e.g. after "Clear").
    <Form
      key={JSON.stringify(filters)}
      action="/transactions"
      className={`${cardClass} grid gap-3 p-4 sm:grid-cols-3`}
    >
      <div className="sm:col-span-3">
        <label htmlFor="q" className={labelClass}>
          Search
        </label>
        <input
          id="q"
          name="q"
          type="search"
          placeholder="Description, note or category"
          defaultValue={filters.q}
          className={inputClass}
        />
      </div>
      <div>
        <label htmlFor="f-type" className={labelClass}>
          Type
        </label>
        <select id="f-type" name="type" defaultValue={filters.type ?? ""} className={inputClass}>
          <option value="">All</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
          <option value="transfer">Transfer</option>
        </select>
      </div>
      <div>
        <label htmlFor="f-account" className={labelClass}>
          Account
        </label>
        <select id="f-account" name="account" defaultValue={filters.account ?? ""} className={inputClass}>
          <option value="">All</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="f-category" className={labelClass}>
          Category
        </label>
        <select id="f-category" name="category" defaultValue={filters.category ?? ""} className={inputClass}>
          <option value="">All</option>
          <optgroup label="Expense">
            {categories.filter((c) => c.type === "expense").map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Income">
            {categories.filter((c) => c.type === "income").map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
        </select>
      </div>
      <div>
        <label htmlFor="from" className={labelClass}>
          From
        </label>
        <input id="from" name="from" type="date" defaultValue={filters.from} className={inputClass} />
      </div>
      <div>
        <label htmlFor="to" className={labelClass}>
          To
        </label>
        <input id="to" name="to" type="date" defaultValue={filters.to} className={inputClass} />
      </div>
      <div className="flex items-end gap-2">
        <button type="submit" className={primaryButton}>
          Apply
        </button>
        {isFiltered && (
          <Link href="/transactions" className={secondaryButton}>
            Clear
          </Link>
        )}
      </div>
    </Form>
  );
}

function pageHref(filters: Filters, page: number) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) {
    if (k !== "page" && v) params.set(k, String(v));
  }
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/transactions?${qs}` : "/transactions";
}

function Pagination({
  filters,
  page,
  pageCount,
  total,
}: {
  filters: Filters;
  page: number;
  pageCount: number;
  total: number;
}) {
  if (total === 0) return null;
  const linkClass = "rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700";
  const disabledClass = `${linkClass} pointer-events-none opacity-40`;

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
      <p className="text-sm text-zinc-500">
        Page {page} of {pageCount} · {total} transaction{total === 1 ? "" : "s"}
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={pageHref(filters, page - 1)} className={linkClass}>
            ← Previous
          </Link>
        ) : (
          <span aria-disabled className={disabledClass}>← Previous</span>
        )}
        {page < pageCount ? (
          <Link href={pageHref(filters, page + 1)} className={linkClass}>
            Next →
          </Link>
        ) : (
          <span aria-disabled className={disabledClass}>Next →</span>
        )}
      </div>
    </nav>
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

function ReceiptCount({ count }: { count: number }) {
  const label = `${count} ${count === 1 ? "receipt" : "receipts"}`;
  return (
    <span title={label} className="flex items-center gap-0.5 text-sm text-zinc-500">
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
        <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
      </svg>
      <span className="sr-only">{label}</span>
      {count > 1 && <span aria-hidden>{count}</span>}
    </span>
  );
}
