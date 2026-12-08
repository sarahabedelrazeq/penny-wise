"use client";

import { useRef, useState } from "react";
import { readTextFile } from "@/app/lib/import/csv";
import { primaryButton, secondaryButton } from "../ui";

export type ImportSource = { text: string; fileName: string | null };

/** Step 1: pick a CSV file, or paste rows copied from Excel / Google Sheets. */
export default function SourceStep({
  mode,
  onLoaded,
}: {
  mode: "file" | "paste";
  onLoaded: (source: ImportSource) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pasted, setPasted] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function load(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const text = await readTextFile(file);
      if (!text.trim()) throw new Error("That file is empty.");
      onLoaded({ text, fileName: file.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t read that file.");
    }
  }

  if (mode === "paste") {
    return (
      <div className="flex flex-col gap-3">
        <label htmlFor="paste" className="text-sm font-medium">
          Paste rows from Excel or Google Sheets
        </label>
        <textarea
          id="paste"
          rows={10}
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
          placeholder={"Date\tDescription\tAmount\n2026-12-01\tSalary\t3200\n2026-12-02\tGroceries\t-80.50"}
          className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-900"
        />
        <p className="text-sm text-zinc-500">
          Select the cells in your spreadsheet (include the header row if you
          have one), copy, and paste here.
        </p>
        <div>
          <button
            type="button"
            disabled={!pasted.trim()}
            onClick={() => onLoaded({ text: pasted, fileName: null })}
            className={primaryButton}
          >
            Continue
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          load(e.dataTransfer.files[0]);
        }}
        className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center ${
          dragging
            ? "border-zinc-900 bg-zinc-50 dark:border-zinc-100 dark:bg-zinc-900"
            : "border-zinc-300 dark:border-zinc-700"
        }`}
      >
        <p className="font-medium">Drop your bank statement here</p>
        <p className="text-sm text-zinc-500">
          A .csv export from your online banking, up to 2 MB.
        </p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={secondaryButton}
        >
          Choose file
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          className="sr-only"
          aria-label="CSV file"
          onChange={(e) => {
            load(e.target.files?.[0]);
            e.target.value = ""; // allow picking the same file again
          }}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
