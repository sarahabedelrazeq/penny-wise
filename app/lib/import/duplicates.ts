/**
 * Duplicate detection for imports. Pure, so it's easy to test; the server
 * runs it against the account's existing transactions.
 */

export type DuplicateCandidate = {
  line: number;
  occurredOn: string;
  type: "income" | "expense";
  amountCents: number;
  description: string | null;
};

/** A transaction already in the account, as income/expense from its point of view. */
export type ExistingTransaction = Omit<DuplicateCandidate, "line">;

export type Duplicate =
  /** Matches a transaction already saved in the account (e.g. a statement imported twice). */
  | { line: number; kind: "existing"; existingDescription: string | null }
  /** Same as an earlier row in this import. Often legit (two coffees), so only flagged. */
  | { line: number; kind: "file"; sameAsLine: number };

/** Lowercase letters and digits only: "TST* Blue Bottle #12" → "tstbluebottle12". */
export const normalizeDescription = (s: string | null) =>
  (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

const key = (t: ExistingTransaction) => `${t.occurredOn}|${t.type}|${t.amountCents}`;

const sameDescription = (a: string | null, b: string | null) => {
  const x = normalizeDescription(a);
  const y = normalizeDescription(b);
  return !x || !y || x === y; // an empty description doesn't rule a match out
};

export function findDuplicates(
  rows: DuplicateCandidate[],
  existing: ExistingTransaction[],
): Duplicate[] {
  // Existing transactions by date|type|amount. Each one can match only one
  // imported row: two identical coffees in the file vs one saved coffee
  // means one duplicate, not two.
  const pool = new Map<string, ExistingTransaction[]>();
  for (const e of existing) {
    const list = pool.get(key(e)) ?? [];
    list.push(e);
    pool.set(key(e), list);
  }
  const seen = new Map<string, DuplicateCandidate[]>();
  const result: Duplicate[] = [];

  for (const r of rows) {
    const k = key(r);
    const candidates = pool.get(k);
    const i = candidates?.findIndex((e) => sameDescription(e.description, r.description)) ?? -1;
    if (candidates && i >= 0) {
      const [match] = candidates.splice(i, 1);
      result.push({ line: r.line, kind: "existing", existingDescription: match.description });
    } else {
      const earlier = seen.get(k)?.find(
        (e) => normalizeDescription(e.description) === normalizeDescription(r.description),
      );
      if (earlier) result.push({ line: r.line, kind: "file", sameAsLine: earlier.line });
    }
    seen.set(k, [...(seen.get(k) ?? []), r]);
  }
  return result;
}
