"use server";

import { z } from "zod";
import { getAccounts, verifySession } from "@/app/lib/dal";
import { db } from "@/db";
import { MAX_IMPORT_ROWS } from "@/app/lib/import/csv";
import { findDuplicates, type Duplicate } from "@/app/lib/import/duplicates";
import { queryAccountTransactions } from "@/app/lib/import/queries";
import { ImportRowSchema } from "@/app/lib/import/validate";

const DuplicateCheckSchema = z.object({
  accountId: z.uuid(),
  rows: z
    .array(
      ImportRowSchema.pick({
        line: true,
        occurredOn: true,
        type: true,
        amountCents: true,
        description: true,
      }),
    )
    .max(MAX_IMPORT_ROWS),
});

/** Which rows are already in the account, or repeat an earlier row. */
export async function checkDuplicates(
  input: z.infer<typeof DuplicateCheckSchema>,
): Promise<{ ok: true; duplicates: Duplicate[] } | { ok: false; message: string }> {
  const parsed = DuplicateCheckSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Those rows don’t look right." };
  const { accountId, rows } = parsed.data;
  if (rows.length === 0) return { ok: true, duplicates: [] };

  const { userId } = await verifySession();
  const accounts = await getAccounts();
  if (!accounts.some((a) => a.id === accountId)) {
    return { ok: false, message: "That account doesn’t exist anymore." };
  }

  const dates = rows.map((r) => r.occurredOn).sort();
  const existing = await queryAccountTransactions(
    db,
    userId,
    accountId,
    dates[0],
    dates.at(-1)!,
  );
  return { ok: true, duplicates: findDuplicates(rows, existing) };
}
