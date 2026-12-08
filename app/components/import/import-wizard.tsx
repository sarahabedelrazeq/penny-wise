"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { checkDuplicates } from "@/app/(app)/import/actions";
import {
  DELIMITERS,
  parseCsv,
  type Delimiter,
  type ParsedCsv,
} from "@/app/lib/import/csv";
import {
  applyMapping,
  guessMapping,
  mappingProblems,
  type ColumnMapping,
} from "@/app/lib/import/mapping";
import type { Duplicate } from "@/app/lib/import/duplicates";
import { validateRecords, type PreviewRow } from "@/app/lib/import/validate";
import type { DateOrder } from "@/app/lib/import/values";
import { inputClass, primaryButton, secondaryButton } from "../ui";
import MappingStep from "./mapping-step";
import PreviewStep from "./preview-step";
import SourceStep, { type ImportSource } from "./source-step";

type Mode = "file" | "paste";
type Account = { id: string; name: string };
type Category = { id: string; name: string; type: "income" | "expense" };

const MODES: { value: Mode; label: string }[] = [
  { value: "file", label: "CSV file" },
  { value: "paste", label: "Paste from spreadsheet" },
];

/** US-style browsers read 03/04 as March 4; most others as 3 April. */
const preferredDateOrder = (): DateOrder =>
  typeof navigator !== "undefined" && navigator.language === "en-US" ? "mdy" : "dmy";

/** Today in the user's time zone, as YYYY-MM-DD. */
const localToday = () => new Date().toLocaleDateString("sv-SE");

export default function ImportWizard({
  accounts,
  categories,
}: {
  accounts: Account[];
  categories: Category[];
}) {
  const [mode, setMode] = useState<Mode>("file");
  const [source, setSource] = useState<ImportSource | null>(null);
  const [delimiter, setDelimiter] = useState<Delimiter | "auto">("auto");
  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [duplicates, setDuplicates] = useState<Duplicate[] | null>(null);
  const [duplicateError, setDuplicateError] = useState<string | null>(null);
  const [checking, startChecking] = useTransition();

  function load(next: ImportSource, sep: Delimiter | "auto") {
    const result = parseCsv(next.text, sep === "auto" ? undefined : sep);
    setSource(next);
    setDelimiter(sep);
    setParsed(result);
    setMapping(guessMapping(result.rows, preferredDateOrder()));
    setPreview(null);
  }

  function showPreview(m: ColumnMapping, rows: string[][]) {
    const next = validateRecords(applyMapping(rows, m), m, categories, localToday());
    setPreview(next);
    setExcluded(new Set());
    setDuplicates(null);
    setDuplicateError(null);

    // Ask the server which rows are already in the account.
    const candidates = next.flatMap((r) => (r.row ? [r.row] : []));
    startChecking(async () => {
      const result = await checkDuplicates({
        accountId,
        rows: candidates.map(({ line, occurredOn, type, amountCents, description }) => ({
          line,
          occurredOn,
          type,
          amountCents,
          description,
        })),
      });
      if (!result.ok) {
        setDuplicateError(result.message);
        return;
      }
      setDuplicates(result.duplicates);
      // Rows already in Penny Wise are left out unless the user ticks them.
      setExcluded(new Set(result.duplicates.filter((d) => d.kind === "existing").map((d) => d.line)));
    });
  }

  function reset() {
    setSource(null);
    setParsed(null);
    setMapping(null);
    setDelimiter("auto");
    setPreview(null);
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
      {preview ? (
        <>
          {checking && (
            <p role="status" className="text-sm text-zinc-500">
              Checking for duplicates…
            </p>
          )}
          {duplicateError && (
            <p role="alert" className="text-sm text-red-600">
              Couldn’t check for duplicates: {duplicateError}
            </p>
          )}
          <PreviewStep
            rows={preview}
            excluded={excluded}
            onExcludedChange={setExcluded}
            categories={categories}
            duplicates={duplicates ?? []}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setPreview(null)} className={secondaryButton}>
              Back to columns
            </button>
          </div>
        </>
      ) : (
        <>
          <MappingStep
            rows={parsed.rows}
            mapping={mapping}
            onChange={setMapping}
            accounts={accounts}
            accountId={accountId}
            onAccountChange={setAccountId}
          />
          <ContinueBar
            problems={mappingProblems(mapping)}
            onContinue={() => showPreview(mapping, parsed.rows)}
          />
        </>
      )}
    </div>
  );
}

function ContinueBar({
  problems,
  onContinue,
}: {
  problems: string[];
  onContinue: () => void;
}) {
  return (
    <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-zinc-200 bg-[var(--background)] py-3 dark:border-zinc-800">
      <button
        type="button"
        disabled={problems.length > 0}
        onClick={onContinue}
        className={primaryButton}
      >
        Preview transactions
      </button>
      {problems.length > 0 && <p className="text-sm text-zinc-500">{problems.join(" ")}</p>}
    </div>
  );
}
