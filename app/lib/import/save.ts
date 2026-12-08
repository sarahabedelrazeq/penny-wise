import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { db as appDb } from "@/db";
import {
  categories,
  financialAccounts,
  importBatches,
  transactions,
} from "@/db/schema";
import { NameSchema } from "../schemas";
import { MAX_IMPORT_ROWS } from "./csv";
import { ImportRowSchema } from "./validate";

/** Any Drizzle Postgres database with batch() (Neon in the app, PGlite in tests). */
type DB = Pick<typeof appDb, "select" | "insert" | "update" | "delete" | "batch">;

export const IMPORT_SOURCES = ["csv", "paste", "manual"] as const;
export type ImportSourceKind = (typeof IMPORT_SOURCES)[number];

export const ImportRequestSchema = z.object({
  source: z.enum(IMPORT_SOURCES),
  fileName: z.string().trim().max(255).nullable(),
  accountId: z.uuid(),
  rows: z
    .array(
      ImportRowSchema.extend({
        /** Create this category (or use one with the same name) for the row. */
        newCategory: NameSchema.nullable(),
      }),
    )
    .min(1, "Pick at least one row to import.")
    .max(MAX_IMPORT_ROWS, `You can import up to ${MAX_IMPORT_ROWS} rows at a time.`),
});

export type ImportRequest = z.input<typeof ImportRequestSchema>;

export type ImportResult =
  | { ok: true; batchId: string; imported: number; createdCategories: string[] }
  | { ok: false; message: string };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

function describeIssue(input: unknown, issue: z.core.$ZodIssue) {
  const [first, index] = issue.path;
  if (first === "rows" && typeof index === "number") {
    const rows = (input as { rows?: { line?: unknown }[] })?.rows;
    const line = rows?.[index]?.line;
    return `Line ${typeof line === "number" ? line : index + 1}: ${issue.message}`;
  }
  return issue.message;
}

/**
 * Saves the rows as transactions in one database transaction: either every
 * row is saved, or none is. Failed attempts are kept in the import history.
 */
export async function saveImport(
  db: DB,
  userId: string,
  input: ImportRequest,
): Promise<ImportResult> {
  const parsed = ImportRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: describeIssue(input, parsed.error.issues[0]) };
  }
  const { source, fileName, accountId, rows } = parsed.data;

  const [account] = await db
    .select({ id: financialAccounts.id })
    .from(financialAccounts)
    .where(and(eq(financialAccounts.id, accountId), eq(financialAccounts.userId, userId)));
  if (!account) return { ok: false, message: "That account doesn’t exist anymore." };

  // Every category must be the user's, and of the row's type.
  const owned = await db
    .select({ id: categories.id, name: categories.name, type: categories.type })
    .from(categories)
    .where(eq(categories.userId, userId));
  const byId = new Map(owned.map((c) => [c.id, c]));
  const byName = new Map(owned.map((c) => [`${c.type}:${norm(c.name)}`, c.id]));
  for (const r of rows) {
    if (!r.categoryId) continue;
    const category = byId.get(r.categoryId);
    if (!category) {
      return {
        ok: false,
        message: `Line ${r.line}: that category doesn’t exist anymore. Go back to the columns step and preview again.`,
      };
    }
    if (category.type !== r.type) {
      return { ok: false, message: `Line ${r.line}: “${category.name}” is not an ${r.type} category.` };
    }
  }

  // New categories: reuse one with the same name, otherwise create it.
  const created: { id: string; userId: string; type: "income" | "expense"; name: string }[] = [];
  const categoryFor = (r: (typeof rows)[number]) => {
    if (r.categoryId || !r.newCategory) return r.categoryId;
    const key = `${r.type}:${norm(r.newCategory)}`;
    let id = byName.get(key);
    if (!id) {
      id = crypto.randomUUID();
      byName.set(key, id);
      created.push({ id, userId, type: r.type, name: r.newCategory });
    }
    return id;
  };

  const batchId = crypto.randomUUID();
  const values = rows.map((r) => ({
    userId,
    type: r.type,
    amountCents: r.amountCents,
    accountId,
    categoryId: categoryFor(r),
    description: r.description,
    note: r.note,
    occurredOn: r.occurredOn,
    importBatchId: batchId,
  }));
  const batch = {
    id: batchId,
    userId,
    accountId,
    source,
    fileName,
    rowCount: rows.length,
  };

  try {
    // neon-http runs a batch as a single transaction.
    await db.batch([
      db.insert(importBatches).values({ ...batch, importedCount: rows.length, status: "completed" }),
      ...(created.length ? [db.insert(categories).values(created)] : []),
      db.insert(transactions).values(values),
    ]);
  } catch (e) {
    console.error("Import failed", e);
    const message = isUniqueViolation(e)
      ? "A category with one of these names was just created somewhere else. Try again."
      : "Something went wrong while saving.";
    try {
      await db.insert(importBatches).values({ ...batch, status: "failed", error: message });
    } catch (logError) {
      console.error("Couldn’t record the failed import", logError);
    }
    return { ok: false, message: `Nothing was imported. ${message}` };
  }

  return {
    ok: true,
    batchId,
    imported: rows.length,
    createdCategories: created.map((c) => c.name),
  };
}

function isUniqueViolation(e: unknown) {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}

/**
 * Deletes every transaction an import created (including ones edited since)
 * and marks the import as undone. Categories it created are kept.
 */
export async function undoImportBatch(
  db: DB,
  userId: string,
  batchId: string,
): Promise<{ ok: true; removed: number } | { ok: false; message: string }> {
  if (!z.uuid().safeParse(batchId).success) return { ok: false, message: "Import not found." };

  const [batch] = await db
    .select({ status: importBatches.status })
    .from(importBatches)
    .where(and(eq(importBatches.id, batchId), eq(importBatches.userId, userId)));
  if (!batch) return { ok: false, message: "Import not found." };
  if (batch.status !== "completed") {
    return { ok: false, message: "Only a completed import can be undone." };
  }

  const [removed] = await db.batch([
    db
      .delete(transactions)
      .where(and(eq(transactions.importBatchId, batchId), eq(transactions.userId, userId)))
      .returning({ id: transactions.id }),
    db
      .update(importBatches)
      .set({ status: "undone", undoneAt: new Date() })
      .where(and(eq(importBatches.id, batchId), eq(importBatches.userId, userId))),
  ]);
  return { ok: true, removed: removed.length };
}

/** The user's most recent imports, newest first. */
export async function queryImportHistory(db: DB, userId: string, limit = 20) {
  return db
    .select({
      id: importBatches.id,
      source: importBatches.source,
      fileName: importBatches.fileName,
      accountName: financialAccounts.name,
      rowCount: importBatches.rowCount,
      importedCount: importBatches.importedCount,
      status: importBatches.status,
      error: importBatches.error,
      createdAt: importBatches.createdAt,
      undoneAt: importBatches.undoneAt,
    })
    .from(importBatches)
    .leftJoin(financialAccounts, eq(financialAccounts.id, importBatches.accountId))
    .where(eq(importBatches.userId, userId))
    .orderBy(desc(importBatches.createdAt))
    .limit(limit);
}

export type ImportHistoryEntry = Awaited<ReturnType<typeof queryImportHistory>>[number];
