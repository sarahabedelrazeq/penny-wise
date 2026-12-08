import { isImage } from "@/app/lib/receipts/files";

/** The whole receipt, readable: the image, or the PDF in the browser's viewer. */
export default function FilePreview({
  url,
  contentType,
  title,
  className = "",
}: {
  url: string;
  contentType: string;
  title: string;
  className?: string;
}) {
  if (isImage(contentType)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt={title} className={`mx-auto max-h-full max-w-full object-contain ${className}`} />
    );
  }
  return (
    // Browsers without an inline PDF viewer offer a download here; "Open" is next to it anyway.
    <iframe src={url} title={title} className={`h-full w-full rounded-lg bg-white ${className}`} />
  );
}
