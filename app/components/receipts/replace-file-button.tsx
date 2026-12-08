"use client";

import { useRef, useState, useTransition } from "react";
import { replaceReceiptAction } from "@/app/(app)/receipts/actions";
import { RECEIPT_ACCEPT } from "@/app/lib/receipts/files";
import { shrinkImage } from "@/app/lib/receipts/shrink";
import { secondaryButton } from "../ui";

/** Swaps the file for a new one (a clearer photo, the final invoice…). Details stay. */
export default function ReplaceFileButton({ receiptId }: { receiptId: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function replace(original: File | undefined) {
    if (!original) return;
    setMessage(null);
    start(async () => {
      const form = new FormData();
      form.set("file", await shrinkImage(original));
      try {
        const result = await replaceReceiptAction(receiptId, form);
        setMessage(result.ok ? { ok: true, text: "File replaced." } : { ok: false, text: result.message });
      } catch {
        setMessage({ ok: false, text: "Upload failed. Check your connection and try again." });
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => inputRef.current?.click()}
        className={secondaryButton}
      >
        {pending ? "Uploading…" : "Replace file"}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={RECEIPT_ACCEPT}
        className="sr-only"
        aria-label="New file"
        onChange={(e) => {
          replace(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {message && (
        <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-green-700 dark:text-green-500" : "text-red-600"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
