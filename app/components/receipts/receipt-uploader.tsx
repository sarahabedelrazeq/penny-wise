"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { uploadReceiptAction } from "@/app/(app)/receipts/actions";
import {
  formatBytes,
  MAX_FILES_PER_UPLOAD,
  MAX_RECEIPT_BYTES,
  RECEIPT_ACCEPT,
  RECEIPT_TYPES,
} from "@/app/lib/receipts/files";
import { shrinkImage } from "@/app/lib/receipts/shrink";
import { secondaryButton } from "../ui";

type Item = {
  key: number;
  name: string;
  status: "waiting" | "uploading" | "done" | "error";
  message?: string;
  id?: string;
};

let nextKey = 1;

/** Quick checks before uploading; the server checks the file's contents again. */
function precheck(file: File): string | null {
  if (file.type && !(file.type in RECEIPT_TYPES)) {
    return /heic|heif/i.test(file.type)
      ? "HEIC photos aren’t supported yet. Export it as JPEG first."
      : "Only JPEG, PNG, WebP images and PDFs.";
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    return `${formatBytes(file.size)}: the limit is ${formatBytes(MAX_RECEIPT_BYTES)}.`;
  }
  return null;
}

/**
 * Drop or pick bills and receipts. Each file is uploaded on its own, so one
 * bad file doesn't stop the rest. With `transactionId`, they're attached to it.
 */
export default function ReceiptUploader({
  transactionId,
  compact = false,
}: {
  transactionId?: string;
  compact?: boolean;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = items.some((i) => i.status === "waiting" || i.status === "uploading");

  const patch = (key: number, next: Partial<Item>) =>
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...next } : i)));

  async function upload(list: FileList | null) {
    if (!list?.length || busy) return;
    const files = [...list].slice(0, MAX_FILES_PER_UPLOAD);
    const queued = files.map((f) => ({ file: f, item: { key: nextKey++, name: f.name, status: "waiting" } as Item }));
    const skipped = list.length - files.length;
    setItems([
      ...queued.map((q) => q.item),
      ...(skipped > 0
        ? [{ key: nextKey++, name: `${skipped} more`, status: "error" as const, message: `Up to ${MAX_FILES_PER_UPLOAD} files at a time.` }]
        : []),
    ]);

    for (const { file: original, item } of queued) {
      patch(item.key, { status: "uploading" });
      const file = await shrinkImage(original);
      const problem = precheck(file);
      if (problem) {
        patch(item.key, { status: "error", message: problem });
        continue;
      }
      const form = new FormData();
      form.set("file", file);
      if (transactionId) form.set("transactionId", transactionId);
      try {
        const result = await uploadReceiptAction(form);
        patch(item.key, result.ok ? { status: "done", id: result.id } : { status: "error", message: result.message });
      } catch {
        patch(item.key, { status: "error", message: "Upload failed. Check your connection and try again." });
      }
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          upload(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed text-center ${
          compact ? "px-4 py-5" : "px-6 py-10"
        } ${
          dragging
            ? "border-zinc-900 bg-zinc-50 dark:border-zinc-100 dark:bg-zinc-900"
            : "border-zinc-300 dark:border-zinc-700"
        }`}
      >
        {!compact && <p className="font-medium">Drop bills and receipts here</p>}
        <p className="text-sm text-zinc-500">
          {compact ? "Drop photos or PDFs here" : "Photos (JPEG, PNG, WebP) or PDFs"}, up to{" "}
          {formatBytes(MAX_RECEIPT_BYTES)} each.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className={secondaryButton}
        >
          {busy ? "Uploading…" : compact ? "Attach files" : "Choose files"}
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={RECEIPT_ACCEPT}
          className="sr-only"
          aria-label="Receipt files"
          onChange={(e) => {
            upload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {items.length > 0 && (
        <ul aria-live="polite" className="flex flex-col gap-1 text-sm">
          {items.map((i) => (
            <li key={i.key} className="flex flex-wrap items-baseline gap-x-2">
              <span className="max-w-64 truncate font-medium">{i.name}</span>
              {i.status === "waiting" && <span className="text-zinc-500">Waiting…</span>}
              {i.status === "uploading" && <span className="text-zinc-500">Uploading…</span>}
              {i.status === "done" &&
                (transactionId ? (
                  <span className="text-green-700 dark:text-green-500">Attached</span>
                ) : (
                  <span className="text-green-700 dark:text-green-500">
                    Uploaded ·{" "}
                    <Link href={`/receipts/${i.id}`} className="underline">
                      add details
                    </Link>
                  </span>
                ))}
              {i.status === "error" && <span className="text-red-600">{i.message}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
