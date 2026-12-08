/**
 * Reading dates and amounts the way banks and spreadsheets write them.
 * Pure functions, used in the browser (preview) and on the server.
 */

// --- Amounts -------------------------------------------------------------------

export type DecimalMark = "auto" | "." | ",";

/**
 * "1,234.56", "1.234,56", "-12.50", "(12.50)", "12.50-", "$1,200", "€ 3,50",
 * "1'234.50", "JOD 15" → signed cents. Returns null if it isn't an amount.
 */
export function parseAmount(raw: string, decimal: DecimalMark = "auto"): number | null {
  let s = raw.trim();
  if (!s) return null;

  // A currency code or symbol is fine; other words mean it's not an amount.
  const letters = s.replace(/[^\p{L}]/gu, "");
  if (letters.length > 3) return null;
  if (/[/:]/.test(s)) return null; // dates and times aren't amounts

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[^\d.,+\-]/g, ""); // drop currency, spaces, apostrophes
  if (s.endsWith("-")) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  if (!/^[\d.,]*\d[\d.,]*$/.test(s)) return null;

  let mark: "." | "," | null;
  if (decimal !== "auto") {
    mark = decimal;
  } else {
    const lastDot = s.lastIndexOf(".");
    const lastComma = s.lastIndexOf(",");
    if (lastDot >= 0 && lastComma >= 0) {
      mark = lastDot > lastComma ? "." : ",";
    } else if (lastComma >= 0) {
      // "3,50" is a decimal comma; "1,234" and "1,234,567" are thousands.
      mark = /^\d+,\d{1,2}$/.test(s) ? "," : null;
    } else if (lastDot >= 0) {
      // "1.234.567" is thousands; a single dot is a decimal point.
      mark = (s.match(/\./g) ?? []).length > 1 ? null : ".";
    } else {
      mark = null;
    }
  }

  const [intRaw, fracRaw] = mark && s.includes(mark) ? splitLast(s, mark) : [s, ""];
  // Thousands separators must group digits properly: 1,234,567 — not 12..5.
  if (/[.,]/.test(intRaw)) {
    const sep = intRaw.match(/[.,]/)![0];
    const grouped = new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`);
    if (sep === mark || !grouped.test(intRaw)) return null;
  }
  const intPart = intRaw.replace(/[.,]/g, "");
  if (/[.,]/.test(fracRaw) || !/^\d*$/.test(intPart)) return null;
  if (!intPart && !fracRaw) return null;

  // Whole cents with string math, rounding half up on the third decimal.
  let cents = Number(intPart || "0") * 100 + Number((fracRaw + "00").slice(0, 2));
  if (Number(fracRaw[2] ?? "0") >= 5) cents += 1;
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

function splitLast(s: string, mark: string): [string, string] {
  const i = s.lastIndexOf(mark);
  return [s.slice(0, i), s.slice(i + 1)];
}

// --- Dates ---------------------------------------------------------------------

/** Order of the day, month and year in numeric dates. */
export type DateOrder = "ymd" | "dmy" | "mdy";

export const DATE_ORDERS: { value: DateOrder; label: string; example: string }[] = [
  { value: "ymd", label: "YYYY-MM-DD", example: "2026-12-31" },
  { value: "dmy", label: "DD/MM/YYYY", example: "31/12/2026" },
  { value: "mdy", label: "MM/DD/YYYY", example: "12/31/2026" },
];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1) return null;
  if (d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null; // no Feb 30
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * "2026-12-31", "31/12/2026", "12/31/26", "31.12.2026", "2026-12-31T10:00",
 * "31 Dec 2026", "Dec 31, 2026" → "2026-12-31". Returns null if invalid.
 * `order` decides what 01/02/2026 means.
 */
export function parseDate(raw: string, order: DateOrder): string | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;

  // Month names: "31 dec 2026", "31-dec-26", "dec 31, 2026", "december 31 2026"
  let m = s.match(/^(\d{1,2})[\s\-./]+([a-z]{3})[a-z]*\.?[\s\-./,]+(\d{2,4})\b/);
  if (m) {
    const month = MONTHS.indexOf(m[2]) + 1;
    return month ? iso(+m[3], month, +m[1]) : null;
  }
  m = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{2,4})\b/);
  if (m) {
    const month = MONTHS.indexOf(m[1]) + 1;
    return month ? iso(+m[3], month, +m[2]) : null;
  }

  // Numeric, with an optional time after it.
  m = s.match(/^(\d{1,4})[\-./](\d{1,2})[\-./](\d{1,4})(?:$|[\st])/);
  if (!m) return null;
  const [a, b, c] = [m[1], m[2], m[3]];
  if (a.length === 4) return iso(+a, +b, +c); // year first is never ambiguous
  if (c.length !== 4 && c.length !== 2) return null;
  if (order === "mdy") return iso(+c, +a, +b);
  if (order === "dmy") return iso(+c, +b, +a);
  return null; // "ymd" needs a 4-digit year first
}

/**
 * Finds the date order that reads the most samples (a "Total" row or a bad
 * date shouldn't decide it). When day-first and month-first read the same
 * rows (e.g. all days are ≤ 12), `ambiguous` is true and `prefer` decides.
 */
export function detectDateOrder(
  samples: string[],
  prefer: DateOrder = "dmy",
): { order: DateOrder; ambiguous: boolean } {
  const values = samples.map((v) => v.trim()).filter(Boolean);
  const count = (ok: (v: string) => boolean) => values.filter(ok).length;
  if (values.length && count((v) => /^\d{4}[\-./]/.test(v)) >= values.length * 0.8) {
    return { order: "ymd", ambiguous: false };
  }
  const dmy = count((v) => parseDate(v, "dmy") !== null);
  const mdy = count((v) => parseDate(v, "mdy") !== null);
  if (dmy === 0 && mdy === 0) return { order: prefer, ambiguous: false };
  if (dmy === mdy) return { order: prefer === "mdy" ? "mdy" : "dmy", ambiguous: true };
  return { order: dmy > mdy ? "dmy" : "mdy", ambiguous: false };
}
