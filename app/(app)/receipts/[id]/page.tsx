import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import DeleteButton from "@/app/components/delete-button";
import ReceiptDetailsForm from "@/app/components/receipts/receipt-details-form";
import ReplaceFileButton from "@/app/components/receipts/replace-file-button";
import { cardClass, secondaryButton } from "@/app/components/ui";
import { getReceipt } from "@/app/lib/dal";
import { centsToInput } from "@/app/lib/format";
import { formatBytes } from "@/app/lib/receipts/files";
import { removeReceipt, saveReceiptDetails } from "../actions";

export const metadata: Metadata = { title: "Receipt · Penny Wise" };

export default function ReceiptPage({ params }: PageProps<"/receipts/[id]">) {
  return (
    <main className="flex flex-col gap-4">
      <Link href="/receipts" className="text-sm text-zinc-500 hover:underline">
        ← All receipts
      </Link>
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <Receipt params={params} />
      </Suspense>
    </main>
  );
}

async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const receipt = await getReceipt(id);
  if (!receipt) notFound();

  // Changes when the file is replaced, so the browser never shows the old one.
  const fileUrl = `/receipts/${receipt.id}/file?v=${receipt.updatedAt.getTime()}`;

  return (
    <>
      <h1 className="truncate text-2xl font-semibold">{receipt.vendor ?? receipt.fileName}</h1>
      <section className={`${cardClass} flex flex-wrap items-center gap-3 p-4`}>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{receipt.fileName}</p>
          <p className="text-sm text-zinc-500">
            {receipt.contentType === "application/pdf" ? "PDF" : "Image"} · {formatBytes(receipt.sizeBytes)}
          </p>
        </div>
        <a href={fileUrl} target="_blank" rel="noopener" className={secondaryButton}>
          Open
        </a>
        <a href={`${fileUrl}&download`} className={secondaryButton}>
          Download
        </a>
        <ReplaceFileButton receiptId={receipt.id} />
      </section>

      <section className={`${cardClass} p-4`}>
        <h2 className="mb-3 font-semibold">Details</h2>
        <ReceiptDetailsForm
          action={saveReceiptDetails.bind(null, receipt.id)}
          initial={{
            vendor: receipt.vendor ?? "",
            issuedOn: receipt.issuedOn ?? "",
            amount: receipt.amountCents === null ? "" : centsToInput(receipt.amountCents),
          }}
        />
      </section>

      <div className="flex justify-end">
        <DeleteButton
          action={removeReceipt.bind(null, receipt.id)}
          label="Delete receipt"
          confirmMessage="Delete this receipt and its file? This can’t be undone."
          className="rounded-lg border border-red-300 px-4 py-2 text-sm text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950"
        />
      </div>
    </>
  );
}
