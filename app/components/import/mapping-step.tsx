"use client";

import {
  columnNames,
  dataRows,
  FIELD_LABELS,
  type ColumnMapping,
  type MappingField,
} from "@/app/lib/import/mapping";
import {
  DATE_ORDERS,
  detectDateOrder,
  parseAmount,
  parseDate,
} from "@/app/lib/import/values";
import { formatMoney } from "@/app/lib/format";
import { inputClass, labelClass } from "../ui";
import RawTable from "./raw-table";

type Account = { id: string; name: string };

/** Step 2: tell us which column is which, and which account it's for. */
export default function MappingStep({
  rows,
  mapping,
  onChange,
  accounts,
  accountId,
  onAccountChange,
}: {
  rows: string[][];
  mapping: ColumnMapping;
  onChange: (m: ColumnMapping) => void;
  accounts: Account[];
  accountId: string;
  onAccountChange: (id: string) => void;
}) {
  const names = columnNames(rows, mapping);
  const set = <K extends keyof ColumnMapping>(key: K, value: ColumnMapping[K]) =>
    onChange({ ...mapping, [key]: value });
  const data = dataRows(rows, mapping);
  const dateValues = mapping.date === null ? [] : data.map((r) => r[mapping.date!] ?? "");
  const ambiguous =
    mapping.dateOrder !== "ymd" && detectDateOrder(dateValues, mapping.dateOrder).ambiguous;

  const columnSelect = (field: MappingField, key: keyof ColumnMapping, optional = false) => (
    <div>
      <label htmlFor={`map-${field}`} className={labelClass}>
        {FIELD_LABELS[field]} {optional && <span className="text-zinc-500">(optional)</span>}
      </label>
      <select
        id={`map-${field}`}
        value={(mapping[key] as number | null) ?? ""}
        onChange={(e) => set(key, (e.target.value === "" ? null : Number(e.target.value)) as never)}
        className={inputClass}
      >
        <option value="">{optional ? "Not used" : "Choose a column…"}</option>
        {names.map((n, i) => (
          <option key={i} value={i}>
            {n}
          </option>
        ))}
      </select>
    </div>
  );

  // Label each raw column with the field it's mapped to.
  const fieldOf = new Map<number, string>();
  const mapped: [MappingField, number | null][] = [
    ["date", mapping.date],
    ...(mapping.amountMode === "signed"
      ? ([["amount", mapping.amount]] as [MappingField, number | null][])
      : ([["debit", mapping.debit], ["credit", mapping.credit]] as [MappingField, number | null][])),
    ["description", mapping.description],
    ["note", mapping.note],
    ["category", mapping.category],
  ];
  for (const [field, i] of mapped) if (i !== null) fieldOf.set(i, FIELD_LABELS[field]);

  return (
    <div className="flex flex-col gap-5">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="map-account" className={labelClass}>
            Import into account
          </label>
          <select
            id="map-account"
            value={accountId}
            onChange={(e) => onAccountChange(e.target.value)}
            className={inputClass}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="map-skip" className={labelClass}>
            Skip first lines
          </label>
          <input
            id="map-skip"
            type="number"
            min={0}
            max={Math.max(0, rows.length - 1)}
            value={mapping.skipLines}
            onChange={(e) =>
              set("skipLines", Math.min(Math.max(0, Number(e.target.value) || 0), Math.max(0, rows.length - 1)))
            }
            className={inputClass}
          />
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={mapping.hasHeader}
            onChange={(e) => set("hasHeader", e.target.checked)}
            className="size-4"
          />
          First row has column names
        </label>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {columnSelect("date", "date")}
        <div>
          <label htmlFor="map-date-order" className={labelClass}>
            Date format
          </label>
          <select
            id="map-date-order"
            value={mapping.dateOrder}
            onChange={(e) => set("dateOrder", e.target.value as ColumnMapping["dateOrder"])}
            className={inputClass}
          >
            {DATE_ORDERS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <span className={labelClass}>Amounts are in</span>
          <div className="flex gap-4 pt-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="amountMode"
                checked={mapping.amountMode === "signed"}
                onChange={() => set("amountMode", "signed")}
              />
              One amount column
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="amountMode"
                checked={mapping.amountMode === "split"}
                onChange={() => set("amountMode", "split")}
              />
              Money in & out columns
            </label>
          </div>
        </div>
      </section>
      {ambiguous && (
        <p role="status" className="-mt-2 text-sm text-amber-700 dark:text-amber-400">
          Every date in this file fits both day-first and month-first (e.g. 03/04
          could be March 4 or April 3). Check the date format.
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {mapping.amountMode === "signed" ? (
          columnSelect("amount", "amount")
        ) : (
          <>
            {columnSelect("debit", "debit")}
            {columnSelect("credit", "credit")}
          </>
        )}
        <div>
          <label htmlFor="map-decimal" className={labelClass}>
            Decimal mark
          </label>
          <select
            id="map-decimal"
            value={mapping.decimal}
            onChange={(e) => set("decimal", e.target.value as ColumnMapping["decimal"])}
            className={inputClass}
          >
            <option value="auto">Detect</option>
            <option value=".">1,234.50</option>
            <option value=",">1.234,50</option>
          </select>
        </div>
        {mapping.amountMode === "signed" && (
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={mapping.invertSign}
              onChange={(e) => set("invertSign", e.target.checked)}
              className="size-4"
            />
            Flip signs (purchases are positive)
          </label>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {columnSelect("description", "description", true)}
        {columnSelect("note", "note", true)}
        {columnSelect("category", "category", true)}
      </section>

      <SampleTable rows={data.slice(0, 5)} mapping={mapping} />

      <div>
        <h3 className="mb-2 text-sm font-medium text-zinc-500">Your file</h3>
        <RawTable
          rows={rows}
          headerRow={mapping.hasHeader ? mapping.skipLines : null}
          skipped={mapping.skipLines}
          columnLabels={names.map((_, i) => fieldOf.get(i) ?? null)}
        />
      </div>
    </div>
  );
}

/** The first rows as they'll be read with the current mapping. */
function SampleTable({ rows, mapping }: { rows: string[][]; mapping: ColumnMapping }) {
  const cell = (r: string[], i: number | null) => (i === null ? "" : (r[i] ?? "").trim());
  const amountOf = (r: string[]) => {
    if (mapping.amountMode === "split") {
      const out = parseAmount(cell(r, mapping.debit), mapping.decimal);
      const inn = parseAmount(cell(r, mapping.credit), mapping.decimal);
      if (out === null && inn === null) return null;
      return Math.abs(inn ?? 0) - Math.abs(out ?? 0);
    }
    const v = parseAmount(cell(r, mapping.amount), mapping.decimal);
    return v === null ? null : mapping.invertSign ? -v : v;
  };
  const bad = <span className="text-red-600">can’t read</span>;

  return (
    <div>
      <h3 className="mb-2 text-sm font-medium text-zinc-500">How we read the first rows</h3>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Description</th>
              <th className="px-3 py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {rows.map((r, i) => {
              const date = parseDate(cell(r, mapping.date), mapping.dateOrder);
              const amount = amountOf(r);
              return (
                <tr key={i}>
                  <td className="px-3 py-1.5 tabular-nums">{date ?? bad}</td>
                  <td className="max-w-72 truncate px-3 py-1.5">
                    {cell(r, mapping.description) || <span className="text-zinc-500">—</span>}
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                    {amount === null ? bad : `${amount < 0 ? "−" : amount > 0 ? "+" : ""}${formatMoney(Math.abs(amount))}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
