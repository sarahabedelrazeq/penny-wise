"use client";

import { useState, useTransition } from "react";
import { undoImport } from "@/app/(app)/import/actions";
import type { ImportHistoryEntry } from "@/app/lib/import/save";

const SOURCE_LABELS: Record<ImportHistoryEntry["source"], string> = {
  csv: "CSV file",
  paste: "Pasted rows",
  manual: "Manual entry",
};

const plural = (n: number) => `${n} ${n === 1 ? "transaction" : "transactions"}`;

/** Past imports, newest first, with a way to take one back. */
export default function ImportHistory({ entries }: { entries: ImportHistoryEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-sm text-zinc-500">Nothing imported yet.</p>;
  }
  return (
    <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {entries.map((e) => (
        <HistoryRow key={e.id} entry={e} />
      ))}
    </ul>
  );
}

function HistoryRow({ entry: e }: { entry: ImportHistoryEntry }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function undo() {
    if (!confirm(`Remove the ${plural(e.importedCount)} from this import? This also removes any you’ve edited since.`)) return;
    setError(null);
    start(async () => {
      const result = await undoImport(e.id);
      if (!result.ok) setError(result.message);
    });
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="truncate font-medium">
          {e.fileName ?? SOURCE_LABELS[e.source]}
          <span className="font-normal text-zinc-500"> · {e.accountName ?? "Deleted account"}</span>
        </p>
        <p className="text-sm text-zinc-500">
          <time dateTime={new Date(e.createdAt).toISOString()} suppressHydrationWarning>
            {new Date(e.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
          </time>
          {" · "}
          {e.status === "completed" && plural(e.importedCount)}
          {e.status === "undone" && <>{plural(e.importedCount)}, undone</>}
          {e.status === "failed" && (
            <span className="text-red-600">
              Failed, nothing imported ({e.rowCount} {e.rowCount === 1 ? "row" : "rows"})
              {e.error && `: ${e.error}`}
            </span>
          )}
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
      <StatusBadge status={e.status} />
      {e.status === "completed" && (
        <button
          type="button"
          disabled={pending}
          onClick={undo}
          className="rounded px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100 hover:text-red-600 disabled:opacity-50 dark:hover:bg-zinc-800"
        >
          {pending ? "Undoing…" : "Undo"}
        </button>
      )}
    </li>
  );
}

function StatusBadge({ status }: { status: ImportHistoryEntry["status"] }) {
  if (status === "completed") return null;
  return (
    <span
      className={`ml-auto rounded px-1.5 py-0.5 text-xs font-medium ${
        status === "failed"
          ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"
          : "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200"
      }`}
    >
      {status === "failed" ? "Failed" : "Undone"}
    </span>
  );
}
