import {
  detectDateOrder,
  parseAmount,
  parseDate,
  type DateOrder,
  type DecimalMark,
} from "./values";

/** Which column holds what. Column numbers are 0-based; null = not used. */
export type ColumnMapping = {
  /** Lines to skip before the data (bank name, account number…). */
  skipLines: number;
  /** The first line after the skipped ones holds column names. */
  hasHeader: boolean;
  date: number | null;
  dateOrder: DateOrder;
  /** "signed": one amount column, negative = expense. "split": debit + credit columns. */
  amountMode: "signed" | "split";
  amount: number | null;
  debit: number | null;
  credit: number | null;
  /** Flip signs, e.g. credit-card exports where purchases are positive. */
  invertSign: boolean;
  decimal: DecimalMark;
  description: number | null;
  note: number | null;
  category: number | null;
};

export type MappingField = "date" | "amount" | "debit" | "credit" | "description" | "note" | "category";

export const FIELD_LABELS: Record<MappingField, string> = {
  date: "Date",
  amount: "Amount",
  debit: "Money out",
  credit: "Money in",
  description: "Description",
  note: "Notes",
  category: "Category",
};

/** Header words that hint at each field (English, German, Arabic). */
const HINTS: Record<MappingField, RegExp> = {
  date: /date|datum|booking|buchung|posted|valuta|تاريخ/i,
  amount: /amount|betrag|value|sum|umsatz|مبلغ|القيمة/i,
  debit: /debit|withdraw|money out|paid out|soll|ausgang|مدين|سحب/i,
  credit: /credit|deposit|money in|paid in|haben|eingang|دائن|إيداع/i,
  description: /desc|details|payee|merchant|reference|text|verwendungszweck|empfänger|counterparty|narrative|particulars|بيان|وصف|الشرح/i,
  note: /note|memo|comment|bemerkung|ملاحظ/i,
  category: /categor|kategorie|فئة|تصنيف/i,
};

/** The rows of data, after skipped lines and the header. */
export function dataRows(rows: string[][], m: Pick<ColumnMapping, "skipLines" | "hasHeader">) {
  return rows.slice(m.skipLines + (m.hasHeader ? 1 : 0));
}

export function headerRow(rows: string[][], m: Pick<ColumnMapping, "skipLines" | "hasHeader">) {
  return m.hasHeader ? (rows[m.skipLines] ?? null) : null;
}

/** Column names for the selects: "3 · Description" or "Column 3". */
export function columnNames(rows: string[][], m: Pick<ColumnMapping, "skipLines" | "hasHeader">) {
  const header = headerRow(rows, m);
  const width = rows[0]?.length ?? 0;
  return Array.from({ length: width }, (_, i) =>
    header?.[i]?.trim() ? `${i + 1} · ${header[i].trim()}` : `Column ${i + 1}`,
  );
}

const share = (values: string[], ok: (v: string) => boolean) => {
  const filled = values.filter((v) => v.trim());
  return filled.length ? filled.filter(ok).length / filled.length : 0;
};

/**
 * A first guess at the mapping, from header names and, failing that, from
 * what the values look like. The user can change every choice.
 */
export function guessMapping(rows: string[][], preferOrder: DateOrder = "dmy"): ColumnMapping {
  const width = rows[0]?.length ?? 0;
  const columns = Array.from({ length: width }, (_, i) => i);

  // Skip leading lines that have fewer filled cells than the widest rows
  // (e.g. "Account: 1234" above the table).
  const filled = rows.map((r) => r.filter((c) => c.trim()).length);
  const full = Math.max(0, ...filled);
  let skipLines = 0;
  while (skipLines < Math.min(rows.length - 1, 20) && filled[skipLines] < Math.max(2, full - 1)) {
    skipLines++;
  }

  const first = rows[skipLines] ?? [];
  const sample = rows.slice(skipLines + 1, skipLines + 51);
  const col = (i: number) => sample.map((r) => r[i] ?? "");
  const looksLikeDate = (v: string) =>
    parseDate(v, "dmy") !== null || parseDate(v, "mdy") !== null;
  const looksLikeAmount = (v: string) => parseAmount(v) !== null;

  // A header row has text where the data has dates / amounts.
  const hasHeader =
    first.some((c) => /\p{L}/u.test(c)) &&
    !first.some((c) => looksLikeDate(c)) &&
    first.filter((c) => looksLikeAmount(c)).length === 0;

  const header = hasHeader ? first : [];
  const used = new Set<number>();
  /** By header name first; with `byContent`, else the first column whose values fit. */
  const pick = (
    field: MappingField,
    test?: (i: number) => boolean,
    byContent = true,
  ): number | null => {
    const byName = columns.find(
      (i) => !used.has(i) && HINTS[field].test(header[i] ?? "") && (!test || test(i)),
    );
    const found =
      byName ?? (test && byContent ? columns.find((i) => !used.has(i) && test(i)) : undefined);
    if (found === undefined) return null;
    used.add(found);
    return found;
  };

  const data = hasHeader ? sample : rows.slice(skipLines, skipLines + 50);
  const values = (i: number) => (hasHeader ? col(i) : data.map((r) => r[i] ?? ""));
  const isDateCol = (i: number) => share(values(i), looksLikeDate) >= 0.8;
  const isAmountCol = (i: number) =>
    share(values(i), looksLikeAmount) >= 0.8 && !isDateCol(i);
  const isTextCol = (i: number) =>
    share(values(i), (v) => /\p{L}/u.test(v)) >= 0.5;

  const date = pick("date", isDateCol);
  // Money in / out columns are only recognised by their header names.
  const hasAmounts = (i: number) => share(values(i), looksLikeAmount) > 0;
  const debit = header.length ? pick("debit", hasAmounts, false) : null;
  const credit = header.length ? pick("credit", hasAmounts, false) : null;
  const split = debit !== null && credit !== null;
  if (!split) {
    if (debit !== null) used.delete(debit);
    if (credit !== null) used.delete(credit);
  }
  const amount = split ? null : pick("amount", isAmountCol);
  const category = header.length ? pick("category") : null;
  const note = header.length ? pick("note") : null;
  // Description: a named column, else the text column with the longest values.
  let description = header.length ? pick("description") : null;
  if (description === null) {
    const longest = columns
      .filter((i) => !used.has(i) && isTextCol(i))
      .sort(
        (a, b) =>
          values(b).join("").length - values(a).join("").length,
      )[0];
    if (longest !== undefined) {
      description = longest;
      used.add(longest);
    }
  }

  const dateOrder =
    date === null ? preferOrder : detectDateOrder(values(date), preferOrder).order;

  return {
    skipLines,
    hasHeader,
    date,
    dateOrder,
    amountMode: split ? "split" : "signed",
    amount,
    debit: split ? debit : null,
    credit: split ? credit : null,
    invertSign: false,
    decimal: "auto",
    description,
    note,
    category,
  };
}

/** One data row with the mapped cells, still as text. */
export type RawRecord = {
  /** 1-based line number in the file, for error messages. */
  line: number;
  date: string;
  amount: string;
  debit: string;
  credit: string;
  description: string;
  note: string;
  category: string;
};

export function applyMapping(rows: string[][], m: ColumnMapping): RawRecord[] {
  const offset = m.skipLines + (m.hasHeader ? 1 : 0);
  const cell = (r: string[], i: number | null) => (i === null ? "" : (r[i] ?? "").trim());
  return dataRows(rows, m).map((r, i) => ({
    line: offset + i + 1,
    date: cell(r, m.date),
    amount: m.amountMode === "signed" ? cell(r, m.amount) : "",
    debit: m.amountMode === "split" ? cell(r, m.debit) : "",
    credit: m.amountMode === "split" ? cell(r, m.credit) : "",
    description: cell(r, m.description),
    note: cell(r, m.note),
    category: cell(r, m.category),
  }));
}

/** What is still missing before the rows can be previewed. */
export function mappingProblems(m: ColumnMapping): string[] {
  const problems: string[] = [];
  if (m.date === null) problems.push("Choose the column with the date.");
  if (m.amountMode === "signed" && m.amount === null) {
    problems.push("Choose the column with the amount.");
  }
  if (m.amountMode === "split" && m.debit === null && m.credit === null) {
    problems.push("Choose the money in and/or money out columns.");
  }
  return problems;
}
