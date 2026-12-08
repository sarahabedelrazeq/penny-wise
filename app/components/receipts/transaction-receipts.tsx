import Link from "next/link";
import { attachExistingReceipt, linkReceiptAction } from "@/app/(app)/receipts/actions";
import { formatDay } from "@/app/lib/date-range";
import { formatMoney } from "@/app/lib/format";
import { receiptFileUrl } from "@/app/lib/receipts/files";
import type { listTransactionReceipts, listUnlinkedReceipts } from "@/app/lib/receipts/service";
import { cardClass, inputClass, secondaryButton } from "../ui";
import ReceiptUploader from "./receipt-uploader";

type Attached = Awaited<ReturnType<typeof listTransactionReceipts>>[number];
type Unlinked = Awaited<ReturnType<typeof listUnlinkedReceipts>>[number];

const smallButton =
  "rounded-lg border border-zinc-300 px-3 py-1 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800";

const describe = (r: { vendor: string | null; issuedOn: string | null; amountCents: number | null; fileName: string }) =>
  [r.vendor ?? r.fileName, r.issuedOn && formatDay(r.issuedOn), r.amountCents !== null && formatMoney(r.amountCents)]
    .filter(Boolean)
    .join(" · ");

/** The bills and receipts on a transaction: see, add, attach, detach. */
export default function TransactionReceipts({
  transactionId,
  attached,
  unlinked,
}: {
  transactionId: string;
  attached: Attached[];
  unlinked: Unlinked[];
}) {
  return (
    <section className={`${cardClass} flex flex-col gap-4 p-4`}>
      <h2 className="font-semibold">
        Bills & receipts{attached.length > 0 && <span className="font-normal text-zinc-500"> ({attached.length})</span>}
      </h2>
      {attached.length > 0 && (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {attached.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <Link href={`/receipts/${r.id}`} className="block truncate font-medium hover:underline">
                  {r.vendor ?? r.fileName}
                </Link>
                <p className="truncate text-sm text-zinc-500">
                  {[r.issuedOn && formatDay(r.issuedOn), r.amountCents !== null && formatMoney(r.amountCents), r.vendor && r.fileName]
                    .filter(Boolean)
                    .join(" · ") || (r.contentType === "application/pdf" ? "PDF" : "Image")}
                </p>
              </div>
              <a href={receiptFileUrl(r)} target="_blank" rel="noopener" className={smallButton}>
                Open
              </a>
              <form action={linkReceiptAction.bind(null, r.id, null)}>
                <button type="submit" className={smallButton}>
                  Unlink
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <ReceiptUploader transactionId={transactionId} compact />
      {unlinked.length > 0 && (
        <form action={attachExistingReceipt.bind(null, transactionId)} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="receiptId" className="mb-1 block text-sm font-medium">
              Or attach one you’ve already uploaded
            </label>
            <select id="receiptId" name="receiptId" required className={inputClass}>
              {unlinked.map((r) => (
                <option key={r.id} value={r.id}>
                  {describe(r)}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={secondaryButton}>
            Attach
          </button>
        </form>
      )}
    </section>
  );
}
