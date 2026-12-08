"use client";

import Link from "next/link";
import { useState } from "react";
import {
  DELIMITERS,
  parseCsv,
  type Delimiter,
  type ParsedCsv,
} from "@/app/lib/import/csv";
import { guessMapping, type ColumnMapping } from "@/app/lib/import/mapping";
import type { DateOrder } from "@/app/lib/import/values";
import { inputClass, secondaryButton } from "../ui";
import MappingStep from "./mapping-step";
import SourceStep, { type ImportSource } from "./source-step";

type Mode = "file" | "paste";
type Account = { id: string; name: string };

const MODES: { value: Mode; label: string }[] = [
  { value: "file", label: "CSV file" },
  { value: "paste", label: "Paste from spreadsheet" },
];

/** US-style browsers read 03/04 as March 4; most others as 3 April. */
const preferredDateOrder = (): DateOrder =>
  typeof navigator !== "undefined" && navigator.language === "en-US" ? "mdy" : "dmy";

export default function ImportWizard({ accounts }: { accounts: Account[] }) {
  const [mode, setMode] = useState<Mode>("file");
  const [source, setSource] = useState<ImportSource | null>(null);
  const [delimiter, setDelimiter] = useState<Delimiter | "auto">("auto");
  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");

  function load(next: ImportSource, sep: Delimiter | "auto") {
    const result = parseCsv(next.text, sep === "auto" ? undefined : sep);
    setSource(next);
    setDelimiter(sep);
    setParsed(result);
    setMapping(guessMapping(result.rows, preferredDateOrder()));
  }

  function reset() {
    setSource(null);
    setParsed(null);
    setMapping(null);
    setDelimiter("auto");
  }

  if (accounts.length === 0) {
    return (
      <p>
        You need an account to import into.{" "}
        <Link href="/accounts" className="underline">
          Add one
        </Link>{" "}
        first.
      </p>
    );
  }

  if (!source || !parsed || !mapping) {
    return (
      <div className="flex flex-col gap-4">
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
        <SourceStep mode={mode} onLoaded={(s) => load(s, "auto")} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-medium">{source.fileName ?? "Pasted rows"}</p>
          <p className="text-sm text-zinc-500">
            {parsed.rows.length} lines · {parsed.rows[0]?.length ?? 0} columns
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
              onChange={(e) => load(source, e.target.value as Delimiter | "auto")}
              className={`${inputClass} w-auto`}
            >
              <option value="auto">
                Detect ({DELIMITERS.find((d) => d.value === parsed.delimiter)?.label})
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
      <MappingStep
        rows={parsed.rows}
        mapping={mapping}
        onChange={setMapping}
        accounts={accounts}
        accountId={accountId}
        onAccountChange={setAccountId}
      />
    </div>
  );
}
