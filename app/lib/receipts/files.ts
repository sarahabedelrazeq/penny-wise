/**
 * Which receipt files are accepted, and how they're recognised.
 * Shared by the browser (early checks) and the server (the real check).
 */

/** Per file, after the browser has shrunk large photos. Fits hosting limits (e.g. 4.5 MB on Vercel). */
export const MAX_RECEIPT_BYTES = 4 * 1024 * 1024;
export const MAX_FILES_PER_UPLOAD = 10;

export const RECEIPT_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;

export type ReceiptType = keyof typeof RECEIPT_TYPES;

/** For <input accept>. */
export const RECEIPT_ACCEPT = Object.keys(RECEIPT_TYPES).join(",");

export const isImage = (type: string) => type.startsWith("image/");

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) =>
  sig.every((b, i) => bytes[offset + i] === b);

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/**
 * The file's real type, read from its first bytes. The name and the type the
 * browser reports can't be trusted, so they're never used to decide this.
 */
export function sniffType(bytes: Uint8Array): ReceiptType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "image/webp";
  // PDFs may have a few junk bytes before the header.
  for (let i = 0; i <= Math.min(1024, bytes.length - 5); i++) {
    if (startsWith(bytes, ascii("%PDF-"), i)) return "application/pdf";
  }
  return null;
}

/** A file name that's safe to show and to put in a download header. */
export function cleanFileName(name: string, type: ReceiptType) {
  const ext = RECEIPT_TYPES[type];
  const base = name
    .normalize("NFC")
    .replace(/\.[^.]*$/, "")
    // Control characters, path separators and quotes have no place in a name.
    .replace(/[\u0000-\u001f\u007f/\\"<>:|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+/, "")
    .trim()
    .slice(0, 80);
  return `${base || "receipt"}.${ext}`;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Where the app serves a receipt's file. The version changes when the file is replaced. */
export const receiptFileUrl = (r: { id: string; updatedAt: Date }, download = false) =>
  `/receipts/${r.id}/file?v=${r.updatedAt.getTime()}${download ? "&download" : ""}`;
