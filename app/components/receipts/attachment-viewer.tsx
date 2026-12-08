"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import FilePreview from "./file-preview";
import ReceiptThumb from "./receipt-thumb";

export type Attachment = {
  id: string;
  title: string;
  subtitle: string;
  contentType: string;
  url: string;
  downloadUrl: string;
  /** Buttons shown next to the attachment in the list (open, unlink…). */
  actions?: ReactNode;
};

/**
 * A transaction's attachments as a list; clicking one shows it full size,
 * with previous/next (← →) when there are several.
 */
export default function AttachmentViewer({ items }: { items: Attachment[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [picked, setIndex] = useState<number | null>(null);
  // The list can shrink (unlinked) while the viewer is open: stay in range.
  const index = picked === null || items.length === 0 ? null : Math.min(picked, items.length - 1);
  const current = index === null ? null : items[index];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (current && !dialog.open) dialog.showModal();
    if (!current && dialog.open) dialog.close();
  }, [current]);

  const step = (by: number) =>
    setIndex(index === null ? null : (index + by + items.length) % items.length);

  return (
    <>
      <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {items.map((item, i) => (
          <li key={item.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <button
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Preview ${item.title}`}
              className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <ReceiptThumb url={item.url} contentType={item.contentType} />
            </button>
            <div className="min-w-0 flex-1">
              <button type="button" onClick={() => setIndex(i)} className="block max-w-full truncate text-left font-medium hover:underline">
                {item.title}
              </button>
              <p className="truncate text-sm text-zinc-500">{item.subtitle}</p>
            </div>
            {item.actions}
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        onClose={() => setIndex(null)}
        onKeyDown={(e) => {
          if (items.length < 2) return;
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}
        // Clicking the dimmed backdrop closes it.
        onClick={(e) => {
          if (e.target === e.currentTarget) dialogRef.current?.close();
        }}
        aria-label={current ? `Preview of ${current.title}` : "Preview"}
        className="m-auto h-[92vh] max-h-none w-[min(64rem,94vw)] max-w-none rounded-xl bg-white p-0 text-zinc-900 backdrop:bg-black/70 dark:bg-zinc-900 dark:text-zinc-100"
      >
        {current && (
          <div className="flex h-full flex-col">
            <header className="flex items-center gap-2 border-b border-zinc-200 px-4 py-2 dark:border-zinc-800">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{current.title}</p>
                <p className="truncate text-sm text-zinc-500">
                  {items.length > 1 && `${index! + 1} of ${items.length} · `}
                  {current.subtitle}
                </p>
              </div>
              {items.length > 1 && (
                <>
                  <IconButton label="Previous" onClick={() => step(-1)}>‹</IconButton>
                  <IconButton label="Next" onClick={() => step(1)}>›</IconButton>
                </>
              )}
              <a href={current.url} target="_blank" rel="noopener" className={textButton}>
                Open
              </a>
              <a href={current.downloadUrl} className={textButton}>
                Download
              </a>
              <IconButton label="Close" onClick={() => dialogRef.current?.close()}>✕</IconButton>
            </header>
            <div className="min-h-0 flex-1 bg-zinc-100 p-3 dark:bg-zinc-950">
              <FilePreview key={current.id} url={current.url} contentType={current.contentType} title={current.title} />
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

const textButton = "rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800";

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-9 items-center justify-center rounded-lg text-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
    >
      {children}
    </button>
  );
}
