import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { auth } from "@/auth";
import { db } from "@/db";
import {
  categories,
  financialAccounts,
  transactions,
  type CategoryType,
} from "@/db/schema";
import { queryImportHistory } from "./import/save";
import {
  findReceipt,
  findTransactionOption,
  listReceipts,
  listTransactionReceipts,
  listUnlinkedReceipts,
  suggestTransactions,
  type ReceiptFilter,
} from "./receipts/service";
import { getStorage } from "./storage";
import type { Filters, TransactionInput } from "./schemas";

export const PAGE_SIZE = 20;

/** An error whose message is safe to show the user. */
export class UserError extends Error {}

/** Returns the signed-in user's id, or redirects to /login. */
export const verifySession = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return { userId: session.user.id, user: session.user };
});

function isUniqueViolation(e: unknown) {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export const getAccounts = cache(async () => {
  const { userId } = await verifySession();
  return db
    .select({ id: financialAccounts.id, name: financialAccounts.name })
    .from(financialAccounts)
    .where(eq(financialAccounts.userId, userId))
    .orderBy(asc(financialAccounts.name));
});

/**
 * Balance per account. Income adds, expense subtracts.
 * A transfer subtracts from the source and adds to the destination,
 * so it moves money without changing the user's total.
 */
export async function getAccountsWithBalances() {
  const { userId } = await verifySession();
  const t = transactions;
  const a = financialAccounts;
  return db
    .select({
      id: a.id,
      name: a.name,
      balanceCents: sql<number>`coalesce(sum(
        case
          when ${t.accountId} = ${a.id} and ${t.type} = 'income' then ${t.amountCents}
          when ${t.accountId} = ${a.id} then -${t.amountCents}
          when ${t.toAccountId} = ${a.id} then ${t.amountCents}
        end), 0)`.mapWith(Number),
      transactionCount: count(t.id),
    })
    .from(a)
    .leftJoin(t, or(eq(t.accountId, a.id), eq(t.toAccountId, a.id)))
    .where(eq(a.userId, userId))
    .groupBy(a.id)
    .orderBy(asc(a.name));
}

export async function createAccount(name: string) {
  const { userId } = await verifySession();
  try {
    await db.insert(financialAccounts).values({ userId, name });
  } catch (e) {
    if (isUniqueViolation(e)) throw new UserError(`You already have “${name}”`);
    throw e;
  }
}

export async function deleteAccount(id: string) {
  const { userId } = await verifySession();
  const [{ used }] = await db
    .select({ used: count() })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        or(eq(transactions.accountId, id), eq(transactions.toAccountId, id)),
      ),
    );
  if (used > 0) {
    throw new UserError(
      "This account has transactions. Delete or move them first.",
    );
  }
  await db
    .delete(financialAccounts)
    .where(
      and(eq(financialAccounts.id, id), eq(financialAccounts.userId, userId)),
    );
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export const getCategories = cache(async () => {
  const { userId } = await verifySession();
  return db
    .select({
      id: categories.id,
      name: categories.name,
      type: categories.type,
    })
    .from(categories)
    .where(eq(categories.userId, userId))
    .orderBy(asc(categories.type), asc(categories.name));
});

export async function createCategory(type: CategoryType, name: string) {
  const { userId } = await verifySession();
  try {
    await db.insert(categories).values({ userId, type, name });
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw new UserError(`You already have a ${type} category “${name}”`);
    }
    throw e;
  }
}

/** Transactions in this category become “Uncategorized”. */
export async function deleteCategory(id: string) {
  const { userId } = await verifySession();
  await db
    .delete(categories)
    .where(and(eq(categories.id, id), eq(categories.userId, userId)));
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

const toAccount = alias(financialAccounts, "to_account");

function filterConditions(userId: string, f: Filters): SQL[] {
  const where: SQL[] = [eq(transactions.userId, userId)];
  if (f.type) where.push(eq(transactions.type, f.type));
  if (f.account) {
    where.push(
      or(
        eq(transactions.accountId, f.account),
        eq(transactions.toAccountId, f.account),
      )!,
    );
  }
  if (f.category) where.push(eq(transactions.categoryId, f.category));
  if (f.from) where.push(gte(transactions.occurredOn, f.from));
  if (f.to) where.push(lte(transactions.occurredOn, f.to));
  if (f.q) {
    const pattern = `%${f.q.replace(/[\\%_]/g, "\\$&")}%`;
    where.push(
      or(
        ilike(transactions.description, pattern),
        ilike(transactions.note, pattern),
        ilike(categories.name, pattern),
      )!,
    );
  }
  return where;
}

export async function getTransactionsPage(filters: Filters) {
  const { userId } = await verifySession();
  const where = and(...filterConditions(userId, filters));
  const page = filters.page ?? 1;

  const rowsQuery = db
    .select({
      id: transactions.id,
      type: transactions.type,
      amountCents: transactions.amountCents,
      occurredOn: transactions.occurredOn,
      description: transactions.description,
      note: transactions.note,
      accountName: financialAccounts.name,
      toAccountName: toAccount.name,
      categoryName: categories.name,
      // Table names spelled out: Drizzle leaves columns unqualified in some
      // queries, and a bare "id" here would mean the receipt's id.
      receiptCount: sql<number>`(select count(*) from "receipts" r where r."transaction_id" = "transactions"."id")`.mapWith(Number),
    })
    .from(transactions)
    .innerJoin(financialAccounts, eq(financialAccounts.id, transactions.accountId))
    .leftJoin(toAccount, eq(toAccount.id, transactions.toAccountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(where)
    .orderBy(desc(transactions.occurredOn), desc(transactions.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  // Totals for everything matching the filters (all pages).
  // Transfers are excluded: they are neither income nor expense.
  const summaryQuery = db
    .select({
      total: count(),
      income: sql<number>`coalesce(sum(${transactions.amountCents}) filter (where ${transactions.type} = 'income'), 0)`.mapWith(Number),
      expense: sql<number>`coalesce(sum(${transactions.amountCents}) filter (where ${transactions.type} = 'expense'), 0)`.mapWith(Number),
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(where);

  const [rows, [summary]] = await Promise.all([rowsQuery, summaryQuery]);
  return {
    rows,
    page,
    pageCount: Math.max(1, Math.ceil(summary.total / PAGE_SIZE)),
    total: summary.total,
    income: summary.income,
    expense: summary.expense,
  };
}

export async function getTransaction(id: string) {
  const { userId } = await verifySession();
  const [row] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId)));
  return row ?? null;
}

/** Make sure every account/category the transaction points to is the user's. */
async function assertOwnedRefs(userId: string, input: TransactionInput) {
  const accountIds = [input.accountId];
  if (input.type === "transfer") accountIds.push(input.toAccountId);

  const owned = await db
    .select({ id: financialAccounts.id })
    .from(financialAccounts)
    .where(
      and(
        eq(financialAccounts.userId, userId),
        inArray(financialAccounts.id, accountIds),
      ),
    );
  if (owned.length !== new Set(accountIds).size) {
    throw new UserError("That account doesn’t exist anymore.");
  }

  if (input.type !== "transfer" && input.categoryId) {
    const [cat] = await db
      .select({ type: categories.type })
      .from(categories)
      .where(
        and(eq(categories.id, input.categoryId), eq(categories.userId, userId)),
      );
    if (!cat) throw new UserError("That category doesn’t exist anymore.");
    if (cat.type !== input.type) {
      throw new UserError(`Pick a ${input.type} category.`);
    }
  }
}

function toRow(input: TransactionInput) {
  return {
    type: input.type,
    amountCents: input.amount,
    accountId: input.accountId,
    toAccountId: input.type === "transfer" ? input.toAccountId : null,
    categoryId: input.type === "transfer" ? null : input.categoryId,
    occurredOn: input.occurredOn,
    description: input.description,
    note: input.note,
  };
}

export async function createTransaction(input: TransactionInput) {
  const { userId } = await verifySession();
  await assertOwnedRefs(userId, input);
  await db.insert(transactions).values({ ...toRow(input), userId });
}

export async function updateTransaction(id: string, input: TransactionInput) {
  const { userId } = await verifySession();
  await assertOwnedRefs(userId, input);
  const updated = await db
    .update(transactions)
    .set(toRow(input))
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId)))
    .returning({ id: transactions.id });
  if (updated.length === 0) throw new UserError("Transaction not found.");
}

export async function deleteTransaction(id: string) {
  const { userId } = await verifySession();
  await db
    .delete(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId)));
}

// ---------------------------------------------------------------------------
// Imports
// ---------------------------------------------------------------------------

export async function getImportHistory() {
  const { userId } = await verifySession();
  return queryImportHistory(db, userId);
}

// ---------------------------------------------------------------------------
// Receipts
// ---------------------------------------------------------------------------

/** What the receipt functions need, for the signed-in user. */
export async function receiptContext() {
  const { userId } = await verifySession();
  return { db, storage: getStorage(), userId };
}

export async function getReceipts(filter: ReceiptFilter = "all") {
  const { userId } = await verifySession();
  return listReceipts(db, userId, filter);
}

export async function getReceipt(id: string) {
  const { userId } = await verifySession();
  return findReceipt(db, userId, id);
}

/** The receipt's transaction, or ways to pick one. */
export async function getReceiptLinking(
  receipt: { transactionId: string | null; amountCents: number | null; issuedOn: string | null },
  q: string,
) {
  const { userId } = await verifySession();
  if (receipt.transactionId) {
    return { linked: await findTransactionOption(db, userId, receipt.transactionId), matches: [], others: [] };
  }
  return { linked: null, ...(await suggestTransactions(db, userId, receipt, q)) };
}

/** Receipts on a transaction, and the unlinked ones that could be added. */
export async function getTransactionReceipts(transactionId: string) {
  const { userId } = await verifySession();
  const [attached, unlinked] = await Promise.all([
    listTransactionReceipts(db, userId, transactionId),
    listUnlinkedReceipts(db, userId),
  ]);
  return { attached, unlinked };
}
