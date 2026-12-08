import {
  and,
  between,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { db as appDb } from "@/db";
import { financialAccounts, receipts, transactions } from "@/db/schema";
import type { ReceiptDetails } from "../schemas";
import type { FileStorage } from "../storage";
import {
  cleanFileName,
  formatBytes,
  MAX_RECEIPT_BYTES,
  RECEIPT_TYPES,
  sniffType,
  type ReceiptType,
} from "./files";

/** Any Drizzle Postgres database (Neon in the app, PGlite in tests). */
type DB = Pick<typeof appDb, "select" | "insert" | "update" | "delete">;

/** Everything a receipt operation needs; the caller has already checked the session. */
export type Ctx = { db: DB; storage: FileStorage; userId: string };

export type Result<T = object> = ({ ok: true } & T) | { ok: false; message: string };

/** The parts of an uploaded file we use (a File in the app, anything alike in tests). */
export type Upload = { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> };

type Checked = { bytes: Uint8Array; type: ReceiptType; fileName: string };

/** Reads the upload and checks its size and real type. */
async function checkFile(file: Upload): Promise<Checked | { error: string }> {
  if (!file || file.size === 0) return { error: "That file is empty." };
  if (file.size > MAX_RECEIPT_BYTES) {
    return { error: `“${file.name}” is ${formatBytes(file.size)}; the limit is ${formatBytes(MAX_RECEIPT_BYTES)}.` };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(bytes);
  if (!type) return { error: `“${file.name}” isn’t a JPEG, PNG, WebP image or a PDF.` };
  return { bytes, type, fileName: cleanFileName(file.name, type) };
}

/** A new key for every file version, so a replaced file never shows up from a cache. */
const newKey = (userId: string, type: ReceiptType) =>
  `receipts/${userId}/${crypto.randomUUID()}.${RECEIPT_TYPES[type]}`;

/** Removes a stored file. Failing leaves an orphaned file, not broken data, so it's only logged. */
async function removeQuietly(storage: FileStorage, key: string) {
  try {
    await storage.remove(key);
  } catch (e) {
    console.error(`[receipts] couldn’t delete file ${key}`, e);
  }
}

async function ownsTransaction(db: DB, userId: string, id: string) {
  const [row] = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId)));
  return Boolean(row);
}

/**
 * Stores the file, then records it. If recording fails the file is removed
 * again, so storage and database stay in step.
 */
export async function uploadReceipt(
  { db, storage, userId }: Ctx,
  file: Upload,
  transactionId: string | null = null,
): Promise<Result<{ id: string }>> {
  const checked = await checkFile(file);
  if ("error" in checked) return { ok: false, message: checked.error };
  if (transactionId && !(await ownsTransaction(db, userId, transactionId))) {
    return { ok: false, message: "That transaction doesn’t exist anymore." };
  }

  const key = newKey(userId, checked.type);
  await storage.put(key, checked.bytes, checked.type);
  try {
    const [row] = await db
      .insert(receipts)
      .values({
        userId,
        transactionId,
        fileKey: key,
        fileName: checked.fileName,
        contentType: checked.type,
        sizeBytes: checked.bytes.byteLength,
      })
      .returning({ id: receipts.id });
    return { ok: true, id: row.id };
  } catch (e) {
    await removeQuietly(storage, key);
    throw e;
  }
}

/** Swaps the file but keeps the details and the link. The old file is deleted afterwards. */
export async function replaceReceiptFile(
  { db, storage, userId }: Ctx,
  id: string,
  file: Upload,
): Promise<Result> {
  const checked = await checkFile(file);
  if ("error" in checked) return { ok: false, message: checked.error };
  const current = await findReceipt(db, userId, id);
  if (!current) return { ok: false, message: "Receipt not found." };

  const key = newKey(userId, checked.type);
  await storage.put(key, checked.bytes, checked.type);
  let updated;
  try {
    updated = await db
      .update(receipts)
      .set({
        fileKey: key,
        fileName: checked.fileName,
        contentType: checked.type,
        sizeBytes: checked.bytes.byteLength,
      })
      // Only if nobody replaced it in the meantime.
      .where(and(eq(receipts.id, id), eq(receipts.userId, userId), eq(receipts.fileKey, current.fileKey)))
      .returning({ id: receipts.id });
  } catch (e) {
    await removeQuietly(storage, key);
    throw e;
  }
  if (updated.length === 0) {
    await removeQuietly(storage, key);
    return { ok: false, message: "This receipt changed in the meantime. Reload and try again." };
  }
  await removeQuietly(storage, current.fileKey);
  return { ok: true };
}

export async function updateReceiptDetails(
  { db, userId }: Pick<Ctx, "db" | "userId">,
  id: string,
  details: ReceiptDetails,
): Promise<Result> {
  const updated = await db
    .update(receipts)
    .set({ vendor: details.vendor, issuedOn: details.issuedOn, amountCents: details.amount })
    .where(and(eq(receipts.id, id), eq(receipts.userId, userId)))
    .returning({ id: receipts.id });
  return updated.length ? { ok: true } : { ok: false, message: "Receipt not found." };
}

/** Deletes the record, then the file. */
export async function deleteReceipt({ db, storage, userId }: Ctx, id: string): Promise<Result> {
  const [gone] = await db
    .delete(receipts)
    .where(and(eq(receipts.id, id), eq(receipts.userId, userId)))
    .returning({ fileKey: receipts.fileKey });
  if (!gone) return { ok: false, message: "Receipt not found." };
  await removeQuietly(storage, gone.fileKey);
  return { ok: true };
}

const receiptColumns = {
  id: receipts.id,
  fileKey: receipts.fileKey,
  fileName: receipts.fileName,
  contentType: receipts.contentType,
  sizeBytes: receipts.sizeBytes,
  vendor: receipts.vendor,
  issuedOn: receipts.issuedOn,
  amountCents: receipts.amountCents,
  transactionId: receipts.transactionId,
  createdAt: receipts.createdAt,
  updatedAt: receipts.updatedAt,
};

export async function findReceipt(db: DB, userId: string, id: string) {
  const [row] = await db
    .select(receiptColumns)
    .from(receipts)
    .where(and(eq(receipts.id, id), eq(receipts.userId, userId)));
  return row ?? null;
}

export type ReceiptFilter = "all" | "linked" | "unlinked";

/** The user's receipts, newest first, with the transaction each one belongs to. */
export async function listReceipts(db: DB, userId: string, filter: ReceiptFilter = "all") {
  const where: SQL[] = [eq(receipts.userId, userId)];
  if (filter === "linked") where.push(isNotNull(receipts.transactionId));
  if (filter === "unlinked") where.push(isNull(receipts.transactionId));
  return db
    .select({
      ...receiptColumns,
      transaction: {
        description: transactions.description,
        occurredOn: transactions.occurredOn,
        amountCents: transactions.amountCents,
        type: transactions.type,
      },
    })
    .from(receipts)
    .leftJoin(transactions, eq(transactions.id, receipts.transactionId))
    .where(and(...where))
    .orderBy(desc(receipts.createdAt))
    .limit(200);
}

export type ReceiptListItem = Awaited<ReturnType<typeof listReceipts>>[number];

// ---------------------------------------------------------------------------
// Linking receipts and transactions
// ---------------------------------------------------------------------------

/** Attaches the receipt to a transaction, or detaches it with `null`. */
export async function linkReceipt(
  { db, userId }: Pick<Ctx, "db" | "userId">,
  id: string,
  transactionId: string | null,
): Promise<Result> {
  if (transactionId && !(await ownsTransaction(db, userId, transactionId))) {
    return { ok: false, message: "That transaction doesn’t exist anymore." };
  }
  const updated = await db
    .update(receipts)
    .set({ transactionId })
    .where(and(eq(receipts.id, id), eq(receipts.userId, userId)))
    .returning({ id: receipts.id });
  return updated.length ? { ok: true } : { ok: false, message: "Receipt not found." };
}

const transactionColumns = {
  id: transactions.id,
  type: transactions.type,
  amountCents: transactions.amountCents,
  occurredOn: transactions.occurredOn,
  description: transactions.description,
  accountName: financialAccounts.name,
};

export type TransactionOption = {
  id: string;
  type: "income" | "expense" | "transfer";
  amountCents: number;
  occurredOn: string;
  description: string | null;
  accountName: string;
};

/** Days either side of the bill's date that a payment may fall on. */
const MATCH_DAYS = 14;

const shiftDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * Transactions to link a receipt to. `matches` have the receipt's total
 * (paid within two weeks of its date, when it has one); `others` are the
 * most recent transactions, or the ones matching `q`.
 */
export async function suggestTransactions(
  db: DB,
  userId: string,
  receipt: { amountCents: number | null; issuedOn: string | null },
  q = "",
): Promise<{ matches: TransactionOption[]; others: TransactionOption[] }> {
  const order = [desc(transactions.occurredOn), desc(transactions.createdAt)];

  let matches: TransactionOption[] = [];
  if (receipt.amountCents !== null) {
    const where = [eq(transactions.userId, userId), eq(transactions.amountCents, receipt.amountCents)];
    if (receipt.issuedOn) {
      where.push(
        between(
          transactions.occurredOn,
          shiftDays(receipt.issuedOn, -MATCH_DAYS),
          shiftDays(receipt.issuedOn, MATCH_DAYS),
        ),
      );
    }
    matches = await base(db)
      .where(and(...where))
      // Closest to the bill's date first.
      .orderBy(
        ...(receipt.issuedOn
          ? [sql`abs(${transactions.occurredOn} - ${receipt.issuedOn}::date)`, ...order]
          : order),
      )
      .limit(5);
  }

  const where: SQL[] = [eq(transactions.userId, userId)];
  if (matches.length) where.push(notInArray(transactions.id, matches.map((m) => m.id)));
  const term = q.trim().slice(0, 100);
  if (term) {
    const pattern = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
    where.push(or(ilike(transactions.description, pattern), ilike(transactions.note, pattern))!);
  }
  const others = await base(db).where(and(...where)).orderBy(...order).limit(15);
  return { matches, others };
}

/** The receipts attached to one transaction, oldest first. */
export async function listTransactionReceipts(db: DB, userId: string, transactionId: string) {
  return db
    .select(receiptColumns)
    .from(receipts)
    .where(and(eq(receipts.userId, userId), eq(receipts.transactionId, transactionId)))
    .orderBy(receipts.createdAt);
}

/** Receipts not attached to anything yet, newest first (to attach to a transaction). */
export async function listUnlinkedReceipts(db: DB, userId: string) {
  return db
    .select({
      id: receipts.id,
      fileName: receipts.fileName,
      vendor: receipts.vendor,
      issuedOn: receipts.issuedOn,
      amountCents: receipts.amountCents,
    })
    .from(receipts)
    .where(and(eq(receipts.userId, userId), isNull(receipts.transactionId)))
    .orderBy(desc(receipts.createdAt))
    .limit(100);
}

/** The linked transaction, for the receipt page. */
export async function findTransactionOption(db: DB, userId: string, id: string) {
  const [row] = await base(db)
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId)));
  return (row as TransactionOption | undefined) ?? null;
}

function base(db: DB) {
  return db
    .select(transactionColumns)
    .from(transactions)
    .innerJoin(financialAccounts, eq(financialAccounts.id, transactions.accountId));
}
