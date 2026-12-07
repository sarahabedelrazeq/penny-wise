import { and, desc, eq, lte, sql } from "drizzle-orm";
import type { db as appDb } from "@/db";
import { categories, financialAccounts, transactions } from "@/db/schema";
import type { DateRange } from "./date-range";

/** Any Drizzle Postgres database (Neon in the app, PGlite in tests). */
type DB = Pick<typeof appDb, "select">;

// All sums happen in Postgres; only small result sets come back.
// Every query filters by user_id + occurred_on, which matches the
// (user_id, occurred_on) index on transactions.

const t = transactions;
const cents = (expr: ReturnType<typeof sql>) =>
  sql<number>`coalesce(${expr}, 0)`.mapWith(Number);

/**
 * Totals for the dashboard tiles, in a single pass over the user's rows.
 * Balance = income − expense up to the end of the range. Transfers move
 * money between the user's own accounts, so they never change it.
 */
export async function queryOverview(db: DB, userId: string, range: DateRange) {
  const inRange = sql`${t.occurredOn} between ${range.from} and ${range.to}`;

  const [row] = await db
    .select({
      balance: cents(sql`sum(case
        when ${t.type} = 'income' then ${t.amountCents}
        when ${t.type} = 'expense' then -${t.amountCents}
        else 0 end)`),
      income: cents(sql`sum(${t.amountCents}) filter (where ${t.type} = 'income' and ${inRange})`),
      expense: cents(sql`sum(${t.amountCents}) filter (where ${t.type} = 'expense' and ${inRange})`),
    })
    .from(t)
    .where(and(eq(t.userId, userId), lte(t.occurredOn, range.to)));

  return {
    balance: row.balance,
    income: row.income,
    expense: row.expense,
    net: row.income - row.expense,
  };
}

/** The latest transactions, whatever the selected range. */
export async function queryRecentTransactions(db: DB, userId: string, limit = 5) {
  return db
    .select({
      id: t.id,
      type: t.type,
      amountCents: t.amountCents,
      occurredOn: t.occurredOn,
      description: t.description,
      accountName: financialAccounts.name,
      categoryName: categories.name,
    })
    .from(t)
    .innerJoin(financialAccounts, eq(financialAccounts.id, t.accountId))
    .leftJoin(categories, eq(categories.id, t.categoryId))
    .where(eq(t.userId, userId))
    .orderBy(desc(t.occurredOn), desc(t.createdAt))
    .limit(limit);
}
