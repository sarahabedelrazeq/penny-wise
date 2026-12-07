import { z } from "zod";

/** Calendar dates as "YYYY-MM-DD" strings, computed in UTC. */
type ISODate = string;

export const RANGE_PRESETS = [
  { key: "this-month", label: "This month" },
  { key: "last-month", label: "Last month" },
  { key: "3m", label: "Last 3 months" },
  { key: "6m", label: "Last 6 months" },
  { key: "12m", label: "Last 12 months" },
  { key: "ytd", label: "This year" },
  { key: "custom", label: "Custom" },
] as const;

export type RangeKey = (typeof RANGE_PRESETS)[number]["key"];

export type DateRange = {
  key: RangeKey;
  from: ISODate;
  to: ISODate;
  /** The period right before, used for comparisons. */
  prevFrom: ISODate;
  prevTo: ISODate;
  /** First day of the first and last month shown in the monthly charts. */
  trendFrom: ISODate;
  trendTo: ISODate;
};

const RangeParamsSchema = z.object({
  range: z
    .enum(RANGE_PRESETS.map((p) => p.key) as [RangeKey, ...RangeKey[]])
    .catch("this-month"),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
});

// --- small date helpers (UTC, so no daylight-saving surprises) --------------

const toDate = (d: ISODate) => new Date(`${d}T00:00:00Z`);
const toISO = (d: Date): ISODate => d.toISOString().slice(0, 10);

function addDays(d: ISODate, days: number): ISODate {
  const x = toDate(d);
  x.setUTCDate(x.getUTCDate() + days);
  return toISO(x);
}

const daysInMonth = (y: number, m: number) =>
  new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Moves by whole months, clamping the day (Mar 31 − 1 month → Feb 28). */
function addMonths(d: ISODate, months: number): ISODate {
  const x = toDate(d);
  const y = x.getUTCFullYear();
  const m = x.getUTCMonth() + months;
  const target = new Date(Date.UTC(y, m, 1));
  const day = Math.min(
    x.getUTCDate(),
    daysInMonth(target.getUTCFullYear(), target.getUTCMonth()),
  );
  target.setUTCDate(day);
  return toISO(target);
}

const startOfMonth = (d: ISODate): ISODate => `${d.slice(0, 7)}-01`;

function endOfMonth(d: ISODate): ISODate {
  const x = toDate(d);
  return toISO(new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)));
}

const isEndOfMonth = (d: ISODate) => endOfMonth(d) === d;

function monthsBetween(a: ISODate, b: ISODate) {
  const x = toDate(a);
  const y = toDate(b);
  return (
    (y.getUTCFullYear() - x.getUTCFullYear()) * 12 +
    (y.getUTCMonth() - x.getUTCMonth())
  );
}

const daysBetween = (a: ISODate, b: ISODate) =>
  Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000);

// --- the range ---------------------------------------------------------------

/**
 * The period right before [from, to], used for comparisons.
 * Ranges that start on the 1st shift by whole months, so "Dec 1–7" compares
 * with "Nov 1–7" and "this year so far" with the same days last year.
 * Other ranges shift by their length in days.
 */
function previousPeriod(from: ISODate, to: ISODate) {
  if (from.endsWith("-01")) {
    const months = monthsBetween(from, to) + 1;
    const prevFrom = addMonths(from, -months);
    const prevTo = isEndOfMonth(to)
      ? endOfMonth(addMonths(startOfMonth(to), -months))
      : addMonths(to, -months);
    return { prevFrom, prevTo };
  }
  const length = daysBetween(from, to) + 1;
  return { prevFrom: addDays(from, -length), prevTo: addDays(from, -1) };
}

/** Monthly charts show at least 6 months (and at most 24), ending at `to`. */
function trendWindow(from: ISODate, to: ISODate) {
  const trendTo = startOfMonth(to);
  const months = Math.min(Math.max(monthsBetween(from, to) + 1, 6), 24);
  return { trendFrom: addMonths(trendTo, -(months - 1)), trendTo };
}

/** Reads ?range=&from=&to= and turns it into concrete dates. */
export function resolveRange(
  params: Record<string, string | string[] | undefined>,
  today: ISODate,
): DateRange {
  const first = (v: string | string[] | undefined) =>
    (Array.isArray(v) ? v[0] : v) || undefined;
  const p = RangeParamsSchema.parse({
    range: first(params.range),
    from: first(params.from),
    to: first(params.to),
  });

  let key: RangeKey = p.range;
  let from: ISODate;
  let to: ISODate = today;

  switch (key) {
    case "last-month":
      from = addMonths(startOfMonth(today), -1);
      to = endOfMonth(from);
      break;
    case "3m":
    case "6m":
    case "12m":
      from = addMonths(startOfMonth(today), -(Number.parseInt(key) - 1));
      break;
    case "ytd":
      from = `${today.slice(0, 4)}-01-01`;
      break;
    case "custom":
      if (p.from && p.to) {
        [from, to] = p.from <= p.to ? [p.from, p.to] : [p.to, p.from];
        break;
      }
      key = "this-month";
      from = startOfMonth(today);
      break;
    default:
      from = startOfMonth(today);
  }

  return { key, from, to, ...previousPeriod(from, to), ...trendWindow(from, to) };
}

/** ["2026-07", …, "2026-12"] for the months from `trendFrom` to `trendTo`. */
export function monthsInWindow(trendFrom: ISODate, trendTo: ISODate) {
  const months: string[] = [];
  for (let m = trendFrom; m <= trendTo; m = addMonths(m, 1)) months.push(m.slice(0, 7));
  return months;
}

// --- labels ------------------------------------------------------------------

const dayFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const dayYearFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const monthFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});
const monthYearFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const dayNumFmt = new Intl.DateTimeFormat("en-US", { day: "numeric", timeZone: "UTC" });

/**
 * "Dec 1–7, 2026", "Nov 2026", "Oct 1, 2025 – Jan 15, 2026".
 * Pass `currentYear` to leave out that year: "Dec 1–7", "Nov".
 */
export function formatRange(from: ISODate, to: ISODate, currentYear?: string) {
  const year = from.slice(0, 4);
  const sameYear = year === to.slice(0, 4);
  const showYear = !(sameYear && year === currentYear);
  const suffix = showYear ? `, ${year}` : "";

  if (from.endsWith("-01") && isEndOfMonth(to) && from.slice(0, 7) === to.slice(0, 7)) {
    return (showYear ? monthYearFmt : monthFmt).format(toDate(from));
  }
  if (from.slice(0, 7) === to.slice(0, 7)) {
    return from === to
      ? `${dayFmt.format(toDate(from))}${suffix}`
      : `${dayFmt.format(toDate(from))}–${dayNumFmt.format(toDate(to))}${suffix}`;
  }
  if (sameYear) {
    return `${dayFmt.format(toDate(from))} – ${dayFmt.format(toDate(to))}${suffix}`;
  }
  return `${dayYearFmt.format(toDate(from))} – ${dayYearFmt.format(toDate(to))}`;
}

/** "Dec 7, 2026", or "Dec 7" when the year is `currentYear`. */
export const formatDay = (d: ISODate, currentYear?: string) =>
  (d.slice(0, 4) === currentYear ? dayFmt : dayYearFmt).format(toDate(d));

/** "2026-12" → "Dec" (or "Dec 2026" when `withYear`). */
export const formatMonth = (yyyyMm: string, withYear = false) =>
  (withYear ? monthYearFmt : monthFmt).format(toDate(`${yyyyMm}-01`));
