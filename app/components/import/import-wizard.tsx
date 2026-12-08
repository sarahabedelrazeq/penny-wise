"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { checkDuplicates, importTransactions, undoImport } from "@/app/(app)/import/actions";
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
import BulkEntry, { MANUAL_MAPPING, blankEntry, entriesToRecords, type Entry } from "./bulk-entry";
import MappingStep from "./mapping-step";
import PreviewStep from "./preview-step";
import SourceStep, { type ImportSource } from "./source-step";

type Mode = "file" | "paste" | "manual";
type Account = { id: string; name: string };
type Category = { id: string; name: string; type: "income" | "expense" };

const MODES: { value: Mode; label: string }[] = [
  { value: "file", label: "CSV file" },
  { value: "paste", label: "Paste from spreadsheet" },
  { value: "manual", label: "Enter manually" },
];

type Done = {
  batchId: string;
  imported: number;
  accountId: string;
  accountName: string;
  createdCategories: string[];
  /** Set once the import has been undone: how many transactions were removed. */
  removed?: number;
};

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
  const [entries, setEntries] = useState<Entry[]>([]);
  const [createMissing, setCreateMissing] = useState(true);
  const [saving, startSaving] = useTransition();
  const [saveError, setSaveError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  function load(next: ImportSource, sep: Delimiter | "auto") {
    const result = parseCsv(next.text, sep === "auto" ? undefined : sep);
    setSource(next);
    setDelimiter(sep);
    setParsed(result);
    setMapping(guessMapping(result.rows, preferredDateOrder()));
    setPreview(null);
  }

  function showPreview(m: ColumnMapping, rows: string[][]) {
    review(validateRecords(applyMapping(rows, m), m, categories, localToday()));
  }

  function switchMode(next: Mode) {
    setMode(next);
    if (next === "manual" && entries.length === 0) {
      const today = localToday();
      setEntries(Array.from({ length: 5 }, () => blankEntry(today)));
    }
  }

  function review(next: PreviewRow[]) {
    setPreview(next);
    setSaveError(null);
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

  function runImport() {
    if (!preview) return;
    const rows = preview.flatMap((r) =>
      r.row && !excluded.has(r.line)
        ? [{ ...r.row, newCategory: createMissing && !r.row.categoryId ? r.missingCategory : null }]
        : [],
    );
    setSaveError(null);
    startSaving(async () => {
      try {
        const result = await importTransactions({
          source: mode === "manual" ? "manual" : mode === "file" ? "csv" : "paste",
          fileName: mode === "manual" ? null : (source?.fileName ?? null),
          accountId,
          rows,
        });
        if (!result.ok) {
          setSaveError(result.message);
          return;
        }
        setDone({
          batchId: result.batchId,
          imported: result.imported,
          accountId,
          accountName: accounts.find((a) => a.id === accountId)?.name ?? "your account",
          createdCategories: result.createdCategories,
        });
      } catch {
        setSaveError("Nothing was imported. Couldn’t reach Penny Wise; check your connection and try again.");
      }
    });
  }

  function reset() {
    setSource(null);
    setParsed(null);
    setMapping(null);
    setDelimiter("auto");
    setPreview(null);
    setEntries([]);
    setDone(null);
    setSaveError(null);
    setMode("file");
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

  if (done) {
    return <DoneStep done={done} onUndone={(removed) => setDone({ ...done, removed })} onAgain={reset} />;
  }

  const previewScreen = preview && (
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
        createMissing={createMissing}
        onCreateMissingChange={setCreateMissing}
      />
      <ImportBar
        count={preview.filter((r) => r.row && !excluded.has(r.line)).length}
        accountName={accounts.find((a) => a.id === accountId)?.name ?? ""}
        busy={checking || saving}
        saving={saving}
        error={saveError}
        backLabel={mode === "manual" ? "Back to editing" : "Back to columns"}
        onBack={() => setPreview(null)}
        onImport={runImport}
      />
    </>
  );

  if (mode === "manual") {
    return (
      <div className="flex flex-col gap-4">
        {preview ? (
          <>
            <div>
              <p className="font-medium">Manual entry</p>
              <p className="text-sm text-zinc-500">
                {preview.length} {preview.length === 1 ? "row" : "rows"} into{" "}
                {accounts.find((a) => a.id === accountId)?.name}
              </p>
            </div>
            {previewScreen}
          </>
        ) : (
          <>
            <ModeTabs mode={mode} onChange={switchMode} />
            <BulkEntry
              entries={entries}
              onChange={setEntries}
              accounts={accounts}
              accountId={accountId}
              onAccountChange={setAccountId}
              categories={categories}
              today={localToday()}
              onReview={() =>
                review(
                  validateRecords(
                    entriesToRecords(entries, categories),
                    MANUAL_MAPPING,
                    categories,
                    localToday(),
                  ),
                )
              }
            />
          </>
        )}
      </div>
    );
  }

  if (!source || !parsed || !mapping) {
    return (
      <div className="flex flex-col gap-4">
        <ModeTabs mode={mode} onChange={switchMode} />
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
              disabled={preview !== null}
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
        previewScreen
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

function ModeTabs({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-1">
      {MODES.map((m) => (
        <button
          key={m.value}
          role="tab"
          type="button"
          aria-selected={mode === m.value}
          onClick={() => onChange(m.value)}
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
  );
}

/** The confirm step: nothing is saved until this button is pressed. */
function ImportBar({
  count,
  accountName,
  busy,
  saving,
  error,
  backLabel,
  onBack,
  onImport,
}: {
  count: number;
  accountName: string;
  busy: boolean;
  saving: boolean;
  error: string | null;
  backLabel: string;
  onBack: () => void;
  onImport: () => void;
}) {
  return (
    <div className="sticky bottom-0 flex flex-col gap-2 border-t border-zinc-200 bg-[var(--background)] py-3 dark:border-zinc-800">
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy || count === 0} onClick={onImport} className={primaryButton}>
          {saving
            ? "Importing…"
            : `Import ${count} ${count === 1 ? "transaction" : "transactions"}`}
        </button>
        <button type="button" disabled={saving} onClick={onBack} className={secondaryButton}>
          {backLabel}
        </button>
        {count > 0 && accountName && (
          <p className="text-sm text-zinc-500">
            into <span className="font-medium text-zinc-700 dark:text-zinc-300">{accountName}</span>, all at once
          </p>
        )}
      </div>
    </div>
  );
}

function DoneStep({
  done,
  onUndone,
  onAgain,
}: {
  done: Done;
  onUndone: (removed: number) => void;
  onAgain: () => void;
}) {
  const [undoing, startUndo] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const plural = (n: number) => `${n} ${n === 1 ? "transaction" : "transactions"}`;

  function undo() {
    if (!confirm(`Remove the ${plural(done.imported)} from this import? This also removes any you’ve edited since.`)) return;
    setError(null);
    startUndo(async () => {
      const result = await undoImport(done.batchId);
      if (result.ok) onUndone(result.removed);
      else setError(result.message);
    });
  }

  return (
    <div role="status" className="flex flex-col gap-4 rounded-xl border border-zinc-200 p-6 dark:border-zinc-800">
      {done.removed === undefined ? (
        <>
          <div>
            <p className="text-lg font-semibold">
              Imported {plural(done.imported)} into {done.accountName}
            </p>
            {done.createdCategories.length > 0 && (
              <p className="mt-1 text-sm text-zinc-500">
                New {done.createdCategories.length === 1 ? "category" : "categories"}:{" "}
                {done.createdCategories.join(", ")}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href={`/transactions?account=${done.accountId}`} className={primaryButton}>
              View transactions
            </Link>
            <button type="button" onClick={onAgain} className={secondaryButton}>
              Import more
            </button>
            <button
              type="button"
              disabled={undoing}
              onClick={undo}
              className="rounded-lg px-4 py-2 font-medium text-zinc-500 hover:bg-zinc-100 hover:text-red-600 disabled:opacity-50 dark:hover:bg-zinc-800"
            >
              {undoing ? "Undoing…" : "Undo import"}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="text-lg font-semibold">
            Import undone: removed {plural(done.removed)}
          </p>
          {done.createdCategories.length > 0 && (
            <p className="-mt-2 text-sm text-zinc-500">
              The categories it created are still there; delete them on the Categories page if you don’t need them.
            </p>
          )}
          <div>
            <button type="button" onClick={onAgain} className={primaryButton}>
              Start a new import
            </button>
          </div>
        </>
      )}
    </div>
  );
}
