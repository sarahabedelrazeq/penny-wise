import { and, between, eq, or } from "drizzle-orm";
import type { db as appDb } from "@/db";
import { transactions } from "@/db/schema";
import type { ExistingTransaction } from "./duplicates";

/** Any Drizzle Postgres database (Neon in the app, PGlite in tests). */
type DB = Pick<typeof appDb, "select">;

/**
 * The account's transactions between two dates, seen from that account:
 * a transfer out of it counts as an expense, a transfer into it as income
 * (that's how they appear on the bank statement).
 */
export async function queryAccountTransactions(
  db: DB,
  userId: string,
  accountId: string,
  from: string,
  to: string,
): Promise<ExistingTransaction[]> {
  const t = transactions;
  const rows = await db
    .select({
      occurredOn: t.occurredOn,
      type: t.type,
      amountCents: t.amountCents,
      description: t.description,
      accountId: t.accountId,
    })
    .from(t)
    .where(
      and(
        eq(t.userId, userId),
        or(eq(t.accountId, accountId), eq(t.toAccountId, accountId)),
        between(t.occurredOn, from, to),
      ),
    );

  return rows.map((r) => ({
    occurredOn: r.occurredOn,
    amountCents: r.amountCents,
    description: r.description,
    type:
      r.type === "transfer"
        ? r.accountId === accountId
          ? "expense"
          : "income"
        : r.type,
  }));
}
