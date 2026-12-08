import { z } from "zod";
import type { ColumnMapping, RawRecord } from "./mapping";
import { DATE_ORDERS, parseAmount, parseDate } from "./values";

export const MAX_AMOUNT_CENTS = 1_000_000_000; // $10,000,000 — fits a Postgres integer
const DESCRIPTION_MAX = 100;
const NOTE_MAX = 500;

/**
 * One transaction ready to import. The browser builds these; the server
 * checks them again with the same schema before saving anything.
 */
export const ImportRowSchema = z.object({
  /** Line in the file (or row in the table), for error messages. */
  line: z.number().int().min(1),
  occurredOn: z.iso.date(),
  type: z.enum(["income", "expense"]),
  amountCents: z.number().int().min(1).max(MAX_AMOUNT_CENTS),
  description: z.string().max(DESCRIPTION_MAX).nullable(),
  note: z.string().max(NOTE_MAX).nullable(),
  categoryId: z.uuid().nullable(),
});

export type ImportRow = z.infer<typeof ImportRowSchema>;

/** A row in the preview: the transaction (if it could be read) and what's wrong with it. */
export type PreviewRow = {
  line: number;
  /** The row as it appears in the file, shown when it can't be read. */
  raw: { date: string; description: string; amount: string };
  row: ImportRow | null;
  /** The row can't be imported until these are fixed. */
  errors: string[];
  /** Imported anyway, but worth a look. */
  warnings: string[];
  /** A category name from the file that the user doesn't have (yet). */
  missingCategory: string | null;
};

type Category = { id: string; name: string; type: "income" | "expense" };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Category names in the file that don't exist yet, per type, with how many rows use them. */
export function missingCategories(rows: PreviewRow[]) {
  const found = new Map<string, { name: string; type: "income" | "expense"; rows: number }>();
  for (const r of rows) {
    if (!r.row || !r.missingCategory) continue;
    const key = `${r.row.type}:${norm(r.missingCategory)}`;
    const entry = found.get(key) ?? { name: r.missingCategory, type: r.row.type, rows: 0 };
    entry.rows++;
    found.set(key, entry);
  }
  return [...found.values()].sort((a, b) => b.rows - a.rows);
}

/** Turns mapped rows into transactions, with a reason for every row that fails. */
export function validateRecords(
  records: RawRecord[],
  mapping: ColumnMapping,
  categories: Category[],
  today: string,
): PreviewRow[] {
  const byName = new Map(categories.map((c) => [`${c.type}:${norm(c.name)}`, c.id]));
  const format = DATE_ORDERS.find((o) => o.value === mapping.dateOrder)?.label;
  const inAYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;

  return records.map((r) => {
    const raw = {
      date: r.date,
      description: r.description,
      amount: mapping.amountMode === "signed" ? r.amount : [r.credit, r.debit && `−${r.debit}`].filter(Boolean).join(" / "),
    };
    const errors: string[] = [];
    const warnings: string[] = [];

    // Date
    const occurredOn = r.date ? parseDate(r.date, mapping.dateOrder) : null;
    if (!r.date) errors.push("Date is missing.");
    else if (!occurredOn) errors.push(`“${r.date}” isn’t a valid date (expected ${format}).`);
    else if (occurredOn > inAYear) errors.push("Date is more than a year in the future.");
    else if (occurredOn > today) warnings.push("Date is in the future.");

    // Amount → signed cents
    let cents: number | null = null;
    if (mapping.amountMode === "signed") {
      cents = r.amount ? parseAmount(r.amount, mapping.decimal) : null;
      if (!r.amount) errors.push("Amount is missing.");
      else if (cents === null) errors.push(`“${r.amount}” isn’t a valid amount.`);
      else if (mapping.invertSign) cents = -cents;
    } else {
      const out = r.debit ? parseAmount(r.debit, mapping.decimal) : null;
      const inn = r.credit ? parseAmount(r.credit, mapping.decimal) : null;
      if (r.debit && out === null) errors.push(`“${r.debit}” isn’t a valid amount.`);
      if (r.credit && inn === null) errors.push(`“${r.credit}” isn’t a valid amount.`);
      if (!r.debit && !r.credit) errors.push("Amount is missing (money in and out are both empty).");
      if (out !== null || inn !== null) {
        cents = Math.abs(inn ?? 0) - Math.abs(out ?? 0);
        if (out && inn) warnings.push("Both money in and money out are filled; using the difference.");
      }
    }
    if (cents === 0) errors.push("Amount is zero.");
    if (cents !== null && Math.abs(cents) > MAX_AMOUNT_CENTS) errors.push("Amount is too large.");

    // Text
    let description = r.description || null;
    if (description && description.length > DESCRIPTION_MAX) {
      description = description.slice(0, DESCRIPTION_MAX);
      warnings.push(`Description shortened to ${DESCRIPTION_MAX} characters.`);
    }
    let note = r.note || null;
    if (note && note.length > NOTE_MAX) {
      note = note.slice(0, NOTE_MAX);
      warnings.push(`Notes shortened to ${NOTE_MAX} characters.`);
    }

    const type = cents !== null && cents > 0 ? "income" : "expense";

    // Category: matched by name within the transaction's type.
    let categoryId: string | null = null;
    let missingCategory: string | null = null;
    if (r.category) {
      categoryId = byName.get(`${type}:${norm(r.category)}`) ?? null;
      if (!categoryId) missingCategory = r.category.trim().slice(0, 40);
    }

    if (errors.length || cents === null || !occurredOn) {
      return { line: r.line, raw, row: null, errors, warnings, missingCategory: null };
    }

    const parsed = ImportRowSchema.safeParse({
      line: r.line,
      occurredOn,
      type,
      amountCents: Math.abs(cents),
      description,
      note,
      categoryId,
    });
    if (!parsed.success) {
      return {
        line: r.line,
        raw,
        row: null,
        errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
        warnings,
        missingCategory: null,
      };
    }
    return { line: r.line, raw, row: parsed.data, errors, warnings, missingCategory };
  });
}
