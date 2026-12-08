import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ReceiptUploader from "@/app/components/receipts/receipt-uploader";
import { cardClass } from "@/app/components/ui";
import { getReceipts } from "@/app/lib/dal";
import { formatDay } from "@/app/lib/date-range";
import { formatMoney } from "@/app/lib/format";
import { formatBytes } from "@/app/lib/receipts/files";
import type { ReceiptFilter, ReceiptListItem } from "@/app/lib/receipts/service";

export const metadata: Metadata = { title: "Receipts · Penny Wise" };

const FILTERS: { value: ReceiptFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unlinked", label: "Not linked" },
  { value: "linked", label: "Linked" },
];

export default function ReceiptsPage({ searchParams }: PageProps<"/receipts">) {
  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Bills & receipts</h1>
        <p className="text-zinc-500">
          Keep the paper trail: upload a photo or PDF, then link it to its transaction.
        </p>
      </div>
      <ReceiptUploader />
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <ReceiptList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ReceiptList({ searchParams }: { searchParams: PageProps<"/receipts">["searchParams"] }) {
  const raw = (await searchParams).filter;
  const filter = FILTERS.find((f) => f.value === raw)?.value ?? "all";
  const receipts = await getReceipts(filter);

  return (
    <section className="flex flex-col gap-3">
      <nav aria-label="Filter receipts" className="flex gap-1 text-sm">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={f.value === "all" ? "/receipts" : `/receipts?filter=${f.value}`}
            aria-current={filter === f.value ? "page" : undefined}
            className={`rounded-lg px-3 py-1 ${
              filter === f.value
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {receipts.length === 0 ? (
        <p className="text-zinc-500">
          {filter === "all" ? "No receipts yet." : "Nothing here."}
        </p>
      ) : (
        <ul className={`${cardClass} divide-y divide-zinc-200 dark:divide-zinc-800`}>
          {receipts.map((r) => (
            <li key={r.id}>
              <ReceiptRow receipt={r} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReceiptRow({ receipt: r }: { receipt: ReceiptListItem }) {
  const t = r.transaction;
  return (
    <Link
      href={`/receipts/${r.id}`}
      className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-900"
    >
      <FileBadge contentType={r.contentType} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{r.vendor ?? r.fileName}</p>
        <p className="truncate text-sm text-zinc-500">
          {r.issuedOn ? formatDay(r.issuedOn) : "No date"}
          {" · "}
          {t ? (
            <>Linked to {t.description ?? "a transaction"} ({formatDay(t.occurredOn)})</>
          ) : (
            <span className="text-amber-700 dark:text-amber-400">Not linked</span>
          )}
          {" · "}
          {formatBytes(r.sizeBytes)}
        </p>
      </div>
      {r.amountCents !== null && (
        <span className="font-mono tabular-nums">{formatMoney(r.amountCents)}</span>
      )}
    </Link>
  );
}

function FileBadge({ contentType }: { contentType: string }) {
  const pdf = contentType === "application/pdf";
  return (
    <span
      aria-hidden
      className={`flex size-10 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
        pdf
          ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"
          : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200"
      }`}
    >
      {pdf ? "PDF" : "IMG"}
    </span>
  );
}
