import { and, between, desc, eq, gte, lte, or, sql } from "drizzle-orm";
import type { db as appDb } from "@/db";
import { categories, financialAccounts, transactions } from "@/db/schema";
import { monthsInWindow, type DateRange } from "./date-range";

/** Any Drizzle Postgres database (Neon in the app, PGlite in tests). */
type DB = Pick<typeof appDb, "select">;

// All sums happen in Postgres; only small result sets come back.
// Every query filters by user_id + occurred_on, which matches the
// (user_id, occurred_on) index on transactions.

const t = transactions;
const cents = (expr: ReturnType<typeof sql>) =>
  sql<number>`coalesce(${expr}, 0)`.mapWith(Number);

/**
 * Totals for the dashboard tiles, for the range and the period before it,
 * in a single pass over the user's rows.
 * Balance = income − expense up to a date. Transfers move money between
 * the user's own accounts, so they never change it.
 */
export async function queryOverview(db: DB, userId: string, range: DateRange) {
  const inRange = sql`${t.occurredOn} between ${range.from} and ${range.to}`;
  const inPrev = sql`${t.occurredOn} between ${range.prevFrom} and ${range.prevTo}`;
  const signed = sql`case
        when ${t.type} = 'income' then ${t.amountCents}
        when ${t.type} = 'expense' then -${t.amountCents}
        else 0 end`;

  const [row] = await db
    .select({
      balance: cents(sql`sum(${signed})`),
      prevBalance: cents(sql`sum(${signed}) filter (where ${t.occurredOn} <= ${range.prevTo})`),
      income: cents(sql`sum(${t.amountCents}) filter (where ${t.type} = 'income' and ${inRange})`),
      expense: cents(sql`sum(${t.amountCents}) filter (where ${t.type} = 'expense' and ${inRange})`),
      prevIncome: cents(sql`sum(${t.amountCents}) filter (where ${t.type} = 'income' and ${inPrev})`),
      prevExpense: cents(sql`sum(${t.amountCents}) filter (where ${t.type} = 'expense' and ${inPrev})`),
    })
    .from(t)
    .where(and(eq(t.userId, userId), lte(t.occurredOn, range.to)));

  return {
    balance: row.balance,
    income: row.income,
    expense: row.expense,
    net: row.income - row.expense,
    prev: {
      balance: row.prevBalance,
      income: row.prevIncome,
      expense: row.prevExpense,
      net: row.prevIncome - row.prevExpense,
    },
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

/**
 * Income and expense per month for the chart window. Postgres groups by
 * month; months with no activity are filled in with zeros here.
 */
export async function queryMonthlyTotals(db: DB, userId: string, range: DateRange) {
  const month = sql<string>`to_char(date_trunc('month', ${t.occurredOn}), 'YYYY-MM')`;
  const rows = await db
    .select({
      month,
      income: cents(sql`sum(${t.amountCents}) filter (where ${t.type} = 'income')`),
      expense: cents(sql`sum(${t.amountCents}) filter (where ${t.type} = 'expense')`),
    })
    .from(t)
    .where(
      and(
        eq(t.userId, userId),
        gte(t.occurredOn, range.trendFrom),
        sql`${t.occurredOn} < ${range.trendTo}::date + interval '1 month'`,
      ),
    )
    .groupBy(month);

  const byMonth = new Map(rows.map((r) => [r.month, r]));
  return monthsInWindow(range.trendFrom, range.trendTo).map((m) => ({
    month: m,
    income: byMonth.get(m)?.income ?? 0,
    expense: byMonth.get(m)?.expense ?? 0,
  }));
}

/**
 * Expenses per category in the range (`spent`) and in the period before it
 * (`prevSpent`), largest first. Transactions without a category are grouped
 * as "Uncategorized".
 */
export async function queryCategorySpending(db: DB, userId: string, range: DateRange) {
  const inRange = between(t.occurredOn, range.from, range.to);
  const inPrev = between(t.occurredOn, range.prevFrom, range.prevTo);
  const spent = cents(sql`sum(${t.amountCents}) filter (where ${inRange})`);
  const prevSpent = cents(sql`sum(${t.amountCents}) filter (where ${inPrev})`);
  return db
    .select({
      categoryId: categories.id,
      name: sql<string>`coalesce(${categories.name}, 'Uncategorized')`,
      spent,
      prevSpent,
    })
    .from(t)
    .leftJoin(categories, eq(categories.id, t.categoryId))
    .where(
      and(
        eq(t.userId, userId),
        eq(t.type, "expense"),
        // Only rows inside one of the two periods (they can have a gap between them).
        or(inRange, inPrev),
      ),
    )
    .groupBy(categories.id, categories.name)
    .orderBy(desc(spent), desc(prevSpent), categories.name);
}
