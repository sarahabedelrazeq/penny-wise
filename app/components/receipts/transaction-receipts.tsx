import Link from "next/link";
import { attachExistingReceipt, linkReceiptAction } from "@/app/(app)/receipts/actions";
import { formatDay } from "@/app/lib/date-range";
import { formatMoney } from "@/app/lib/format";
import { receiptFileUrl } from "@/app/lib/receipts/files";
import type { listTransactionReceipts, listUnlinkedReceipts } from "@/app/lib/receipts/service";
import { cardClass, inputClass, secondaryButton } from "../ui";
import AttachmentViewer from "./attachment-viewer";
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
        <AttachmentViewer
          items={attached.map((r) => ({
            id: r.id,
            title: r.vendor ?? r.fileName,
            subtitle:
              [r.issuedOn && formatDay(r.issuedOn), r.amountCents !== null && formatMoney(r.amountCents), r.vendor && r.fileName]
                .filter(Boolean)
                .join(" · ") || (r.contentType === "application/pdf" ? "PDF" : "Image"),
            contentType: r.contentType,
            url: receiptFileUrl(r),
            downloadUrl: receiptFileUrl(r, true),
            actions: (
              <>
                <Link href={`/receipts/${r.id}`} className={smallButton}>
                  Details
                </Link>
                <form action={linkReceiptAction.bind(null, r.id, null)}>
                  <button type="submit" className={smallButton}>
                    Unlink
                  </button>
                </form>
              </>
            ),
          }))}
        />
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
