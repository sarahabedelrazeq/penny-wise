import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import DeleteButton from "@/app/components/delete-button";
import FilePreview from "@/app/components/receipts/file-preview";
import ReceiptDetailsForm from "@/app/components/receipts/receipt-details-form";
import ReplaceFileButton from "@/app/components/receipts/replace-file-button";
import { LinkedTransaction, TransactionPicker } from "@/app/components/receipts/transaction-picker";
import { cardClass, secondaryButton } from "@/app/components/ui";
import { getReceipt, getReceiptLinking } from "@/app/lib/dal";
import { centsToInput } from "@/app/lib/format";
import { formatBytes, isImage, receiptFileUrl } from "@/app/lib/receipts/files";
import { removeReceipt, saveReceiptDetails } from "../actions";

export const metadata: Metadata = { title: "Receipt · Penny Wise" };

export default function ReceiptPage({ params, searchParams }: PageProps<"/receipts/[id]">) {
  return (
    <main className="flex flex-col gap-4">
      <Link href="/receipts" className="text-sm text-zinc-500 hover:underline">
        ← All receipts
      </Link>
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <Receipt params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Receipt({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: PageProps<"/receipts/[id]">["searchParams"];
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const receipt = await getReceipt(id);
  if (!receipt) notFound();

  const rawQ = (await searchParams).q;
  const q = (Array.isArray(rawQ) ? rawQ[0] : rawQ)?.trim() ?? "";
  const linking = await getReceiptLinking(receipt, q);
  const fileUrl = receiptFileUrl(receipt);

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
        <a href={receiptFileUrl(receipt, true)} className={secondaryButton}>
          Download
        </a>
        <ReplaceFileButton receiptId={receipt.id} />
      </section>

      <section
        aria-label="Preview"
        className={`${cardClass} overflow-hidden bg-zinc-100 p-3 dark:bg-zinc-950 ${
          isImage(receipt.contentType) ? "flex max-h-[75vh] justify-center" : "h-[75vh]"
        }`}
      >
        <FilePreview url={fileUrl} contentType={receipt.contentType} title={receipt.fileName} />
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

      <section className={`${cardClass} p-4`}>
        <h2 className="mb-3 font-semibold">Transaction</h2>
        {linking.linked ? (
          <LinkedTransaction receiptId={receipt.id} tx={linking.linked} />
        ) : (
          <>
            <p className="mb-3 text-sm text-zinc-500">Not linked yet. Pick the payment this bill belongs to.</p>
            <TransactionPicker receiptId={receipt.id} matches={linking.matches} others={linking.others} q={q} />
          </>
        )}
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
