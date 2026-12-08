"use client";

/** The parsed file as-is: numbered rows and columns, like a spreadsheet. */
export default function RawTable({
  rows,
  maxRows = 8,
  headerRow,
  skipped = 0,
  columnLabels,
}: {
  rows: string[][];
  maxRows?: number;
  /** Index of the row used as the header, highlighted. */
  headerRow?: number | null;
  /** Leading rows that are skipped, shown dimmed. */
  skipped?: number;
  /** The field each column is mapped to, shown under the column number. */
  columnLabels?: (string | null)[];
}) {
  const width = rows[0]?.length ?? 0;
  const shown = rows.slice(0, maxRows);

  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
      <table className="w-full text-left text-sm">
        <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
          <tr>
            <th className="w-12 px-3 py-2 font-medium">Row</th>
            {Array.from({ length: width }, (_, c) => (
              <th key={c} className="px-3 py-2 font-medium">
                {c + 1}
                {columnLabels?.[c] && (
                  <span className="ml-1.5 rounded bg-zinc-900 px-1.5 py-0.5 text-xs text-white dark:bg-zinc-100 dark:text-zinc-900">
                    {columnLabels[c]}
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {shown.map((r, i) => (
            <tr
              key={i}
              className={i === headerRow ? "font-semibold" : i < skipped ? "text-zinc-400 line-through dark:text-zinc-600" : ""}
            >
              <td className="px-3 py-1.5 text-zinc-500 tabular-nums">{i + 1}</td>
              {r.map((cell, c) => (
                <td key={c} className="max-w-48 truncate px-3 py-1.5" title={cell}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > maxRows && (
        <p className="border-t border-zinc-200 px-3 py-2 text-sm text-zinc-500 dark:border-zinc-800">
          …and {rows.length - maxRows} more rows
        </p>
      )}
    </div>
  );
}
