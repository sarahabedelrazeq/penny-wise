import "server-only";

import { db } from "@/db";
import {
  queryCategorySpending,
  queryMonthlyTotals,
  queryOverview,
  queryRecentTransactions,
} from "./analytics-queries";
import { verifySession } from "./dal";
import type { DateRange } from "./date-range";

// Signed-in wrappers: every query is scoped to the current user.

export async function getOverview(range: DateRange) {
  const { userId } = await verifySession();
  return queryOverview(db, userId, range);
}

export async function getRecentTransactions(limit = 5) {
  const { userId } = await verifySession();
  return queryRecentTransactions(db, userId, limit);
}

export async function getMonthlyTotals(range: DateRange) {
  const { userId } = await verifySession();
  return queryMonthlyTotals(db, userId, range);
}

export async function getCategorySpending(range: DateRange) {
  const { userId } = await verifySession();
  return queryCategorySpending(db, userId, range);
}
