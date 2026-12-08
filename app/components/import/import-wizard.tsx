"use client";

import { useMemo, useState } from "react";
import { DELIMITERS, parseCsv, type Delimiter } from "@/app/lib/import/csv";
import { inputClass, secondaryButton } from "../ui";
import RawTable from "./raw-table";
import SourceStep, { type ImportSource } from "./source-step";

type Mode = "file" | "paste";

const MODES: { value: Mode; label: string }[] = [
  { value: "file", label: "CSV file" },
  { value: "paste", label: "Paste from spreadsheet" },
];

export default function ImportWizard() {
  const [mode, setMode] = useState<Mode>("file");
  const [source, setSource] = useState<ImportSource | null>(null);
  const [delimiter, setDelimiter] = useState<Delimiter | "auto">("auto");

  const parsed = useMemo(
    () =>
      source
        ? parseCsv(source.text, delimiter === "auto" ? undefined : delimiter)
        : null,
    [source, delimiter],
  );

  function reset() {
    setSource(null);
    setDelimiter("auto");
  }

  return (
    <div className="flex flex-col gap-4">
      {!source && (
        <>
          <div role="tablist" className="flex gap-1">
            {MODES.map((m) => (
              <button
                key={m.value}
                role="tab"
                type="button"
                aria-selected={mode === m.value}
                onClick={() => setMode(m.value)}
                className={`rounded-lg px-3 py-1.5 text-sm ${
                  mode === m.value
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <SourceStep mode={mode} onLoaded={setSource} />
        </>
      )}

      {source && parsed && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-medium">{source.fileName ?? "Pasted rows"}</p>
              <p className="text-sm text-zinc-500">
                {parsed.rows.length} rows · {parsed.rows[0]?.length ?? 0} columns
              </p>
            </div>
            <div className="flex items-end gap-2">
              <div>
                <label htmlFor="delimiter" className="mb-1 block text-sm font-medium">
                  Delimiter
                </label>
                <select
                  id="delimiter"
                  value={delimiter}
                  onChange={(e) => setDelimiter(e.target.value as Delimiter | "auto")}
                  className={`${inputClass} w-auto`}
                >
                  <option value="auto">
                    Auto ({DELIMITERS.find((d) => d.value === parsed.delimiter)?.label})
                  </option>
                  {DELIMITERS.map((d) => (
                    <option key={d.label} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <button type="button" onClick={reset} className={secondaryButton}>
                Start over
              </button>
            </div>
          </div>
          {parsed.warnings.map((w) => (
            <p key={w} role="alert" className="text-sm text-amber-700 dark:text-amber-400">
              {w}
            </p>
          ))}
          <RawTable rows={parsed.rows} />
        </div>
      )}
    </div>
  );
}
