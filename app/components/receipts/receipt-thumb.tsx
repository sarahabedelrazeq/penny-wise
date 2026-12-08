import { isImage } from "@/app/lib/receipts/files";

const sizes = { sm: "size-10", md: "size-14" } as const;

/** A small picture of the receipt: the photo itself, or a PDF tile. */
export default function ReceiptThumb({
  url,
  contentType,
  size = "md",
}: {
  url: string;
  contentType: string;
  size?: keyof typeof sizes;
}) {
  const box = `${sizes[size]} shrink-0 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800`;
  if (isImage(contentType)) {
    return (
      // A private, per-user file behind a redirect: next/image can't optimise it.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt="" loading="lazy" decoding="async" className={`${box} bg-zinc-100 object-cover dark:bg-zinc-800`} />
    );
  }
  return (
    <span aria-hidden className={`${box} flex flex-col items-center justify-center gap-0.5 bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="size-5">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5" />
      </svg>
      <span className="text-[10px] leading-none font-semibold">PDF</span>
    </span>
  );
}
