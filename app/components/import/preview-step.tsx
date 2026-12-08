"use client";

import { useState } from "react";
import { formatMoney } from "@/app/lib/format";
import type { Duplicate } from "@/app/lib/import/duplicates";
import { missingCategories, type PreviewRow } from "@/app/lib/import/validate";

type Category = { id: string; name: string };
type Filter = "all" | "attention" | "duplicates";

/**
 * Step 3: every row as a transaction, with what's wrong with it.
 * Rows with errors can't be imported; any other row can be left out.
 */
export default function PreviewStep({
  rows,
  excluded,
  onExcludedChange,
  categories,
  duplicates,
  createMissing,
  onCreateMissingChange,
}: {
  rows: PreviewRow[];
  excluded: Set<number>;
  onExcludedChange: (next: Set<number>) => void;
  categories: Category[];
  duplicates: Duplicate[];
  createMissing: boolean;
  onCreateMissingChange: (next: boolean) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));

  const importable = rows.filter((r) => r.row);
  const withErrors = rows.length - importable.length;
  const selected = importable.filter((r) => !excluded.has(r.line)).length;
  const duplicateOf = new Map(duplicates.map((d) => [d.line, d]));
  const alreadySaved = duplicates.filter((d) => d.kind === "existing").length;
  const needsAttention = (r: PreviewRow) =>
    r.errors.length > 0 || r.warnings.length > 0 || duplicateOf.has(r.line);
  const shown =
    filter === "all"
      ? rows
      : filter === "attention"
        ? rows.filter(needsAttention)
        : rows.filter((r) => duplicateOf.has(r.line));
  const allSelected = selected === importable.length && importable.length > 0;
  const missing = missingCategories(rows);

  const toggle = (line: number) => {
    const next = new Set(excluded);
    if (next.has(line)) next.delete(line);
    else next.add(line);
    onExcludedChange(next);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm" aria-live="polite">
          <strong>{selected}</strong> of {rows.length} rows will be imported
          {withErrors > 0 && (
            <>
              {" · "}
              <span className="text-red-600">{withErrors} with errors (skipped)</span>
            </>
          )}
          {alreadySaved > 0 && <> · {alreadySaved} already in Penny Wise</>}
        </p>
        <div role="tablist" className="flex gap-1 text-sm">
          {(
            [
              ["all", `All rows (${rows.length})`],
              ["attention", `Needs attention (${rows.filter(needsAttention).length})`],
              ["duplicates", `Duplicates (${duplicates.length})`],
            ] as [Filter, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              role="tab"
              type="button"
              aria-selected={filter === value}
              onClick={() => setFilter(value)}
              className={`rounded-lg px-3 py-1 ${
                filter === value
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {missing.length > 0 && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm dark:border-amber-900 dark:bg-amber-950/40">
          <p className="font-medium">
            {missing.length} {missing.length === 1 ? "category isn’t" : "categories aren’t"} in Penny Wise yet:
          </p>
          <p className="mt-1 text-zinc-700 dark:text-zinc-300">
            {missing.map((m) => `${m.name} (${m.type}, ${m.rows} ${m.rows === 1 ? "row" : "rows"})`).join(" · ")}
          </p>
          <label className="mt-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={createMissing}
              onChange={(e) => onCreateMissingChange(e.target.checked)}
              className="size-4"
            />
            Create {missing.length === 1 ? "this category" : "these categories"} when importing
          </label>
          {!createMissing && (
            <p className="mt-1 text-zinc-600 dark:text-zinc-400">These rows will be imported as Uncategorized.</p>
          )}
        </div>
      )}

      <div className="max-h-[32rem] overflow-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="w-10 px-3 py-2">
                <input
                  type="checkbox"
                  aria-label="Include all rows"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = selected > 0 && !allSelected;
                  }}
                  onChange={() =>
                    onExcludedChange(
                      allSelected ? new Set(importable.map((r) => r.line)) : new Set(),
                    )
                  }
                  className="size-4"
                />
              </th>
              <th className="px-3 py-2 font-medium">Line</th>
              <th className="px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Description</th>
              <th className="px-3 py-2 font-medium">Category</th>
              <th className="px-3 py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {shown.map((r) => {
              const t = r.row;
              const included = t !== null && !excluded.has(r.line);
              return (
                <tr
                  key={r.line}
                  className={
                    r.errors.length
                      ? "bg-red-50/60 dark:bg-red-950/30"
                      : included
                        ? ""
                        : "text-zinc-400 dark:text-zinc-600"
                  }
                >
                  <td className="px-3 py-2 align-top">
                    <input
                      type="checkbox"
                      aria-label={`Include line ${r.line}`}
                      checked={included}
                      disabled={!t}
                      onChange={() => toggle(r.line)}
                      className="size-4"
                    />
                  </td>
                  <td className="px-3 py-2 align-top text-zinc-500 tabular-nums">{r.line}</td>
                  <td className="px-3 py-2 align-top whitespace-nowrap tabular-nums">
                    {t?.occurredOn ?? <Raw value={r.raw.date} />}
                  </td>
                  <td className="px-3 py-2 align-top">
                    <p className="max-w-80 truncate" title={t?.description ?? ""}>
                      {t ? (t.description ?? <span className="text-zinc-500">—</span>) : <Raw value={r.raw.description} />}
                    </p>
                    {r.errors.map((e) => (
                      <p key={e} className="text-xs text-red-600">
                        <span aria-hidden>✕ </span>
                        {e}
                      </p>
                    ))}
                    <DuplicateNote duplicate={duplicateOf.get(r.line)} />
                    {r.warnings.map((w) => (
                      <p key={w} className="text-xs text-amber-700 dark:text-amber-400">
                        <span aria-hidden>! </span>
                        {w}
                      </p>
                    ))}
                  </td>
                  <td className="px-3 py-2 align-top whitespace-nowrap">
                    {!t ? (
                      "—"
                    ) : t.categoryId ? (
                      categoryName.get(t.categoryId)
                    ) : createMissing && r.missingCategory ? (
                      <>
                        {r.missingCategory}{" "}
                        <span className="rounded bg-amber-100 px-1 text-xs text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
                          new
                        </span>
                      </>
                    ) : (
                      <span className="text-zinc-500">Uncategorized</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right align-top font-mono whitespace-nowrap tabular-nums">
                    {t ? `${t.type === "income" ? "+" : "−"}${formatMoney(t.amountCents)}` : <Raw value={r.raw.amount} />}
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-zinc-500">
                  {filter === "duplicates" ? "No duplicates found." : "Nothing needs your attention."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** A value straight from the file, for rows that couldn't be read. */
function Raw({ value }: { value: string }) {
  return value ? (
    <span className="text-zinc-500">{value}</span>
  ) : (
    <span className="text-zinc-400 italic dark:text-zinc-600">empty</span>
  );
}

function DuplicateNote({ duplicate }: { duplicate?: Duplicate }) {
  if (!duplicate) return null;
  return (
    <p className="text-xs text-zinc-600 dark:text-zinc-400">
      <span className="mr-1 rounded bg-zinc-200 px-1.5 py-0.5 font-medium text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100">
        {duplicate.kind === "existing" ? "Already imported" : "Possible duplicate"}
      </span>
      {duplicate.kind === "existing"
        ? `Matches “${duplicate.existingDescription ?? "a transaction"}” on the same day. Left out; tick it to import anyway.`
        : `Same date, amount and description as line ${duplicate.sameAsLine}.`}
    </p>
  );
}
