/**
 * CSV / TSV parsing for bank exports and spreadsheet pastes.
 * Runs in the browser: the raw file never leaves the user's computer.
 *
 * Follows RFC 4180: quoted fields, "" for a quote inside a quoted field,
 * line breaks inside quotes, CRLF / LF / CR line endings, and a leading BOM
 * (Excel adds one when saving "CSV UTF-8").
 */

export const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_IMPORT_ROWS = 1000;

export const DELIMITERS = [
  { value: ",", label: "Comma ( , )" },
  { value: ";", label: "Semicolon ( ; )" },
  { value: "\t", label: "Tab" },
  { value: "|", label: "Pipe ( | )" },
] as const;

export type Delimiter = (typeof DELIMITERS)[number]["value"];

export type ParsedCsv = {
  rows: string[][];
  delimiter: Delimiter;
  /** Problems worth telling the user about (the parse still succeeds). */
  warnings: string[];
};

/** Count how often `ch` appears outside quotes in a line. */
function countOutsideQuotes(line: string, ch: string) {
  let n = 0;
  let quoted = false;
  for (const c of line) {
    if (c === '"') quoted = !quoted;
    else if (c === ch && !quoted) n++;
  }
  return n;
}

/**
 * Picks the delimiter that splits the first lines into the same number of
 * columns most consistently. Spreadsheet pastes are tab-separated; many
 * European banks use semicolons because the comma is their decimal mark.
 */
export function detectDelimiter(text: string): Delimiter {
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r\n|\n|\r/)
    .filter((l) => l.trim() !== "")
    .slice(0, 20);

  let best: Delimiter = ",";
  let bestScore = -1;
  for (const { value } of DELIMITERS) {
    const counts = lines.map((l) => countOutsideQuotes(l, value));
    const first = counts.find((c) => c > 0) ?? 0;
    if (first === 0) continue;
    // Lines that agree with the most common count, weighted by column count.
    const freq = new Map<number, number>();
    for (const c of counts) freq.set(c, (freq.get(c) ?? 0) + 1);
    const [mode, agree] = [...freq.entries()].sort((a, b) => b[1] - a[1])[0];
    if (mode === 0) continue;
    const score = agree * 100 + mode;
    if (score > bestScore) {
      bestScore = score;
      best = value;
    }
  }
  return best;
}

export function parseCsv(text: string, delimiter?: Delimiter): ParsedCsv {
  const input = text.replace(/^﻿/, "");
  const sep = delimiter ?? detectDelimiter(input);
  const warnings: string[] = [];
  const rows: string[][] = [];

  let row: string[] = [];
  let field = "";
  let quoted = false;
  let i = 0;

  const endField = () => {
    row.push(field);
    field = "";
  };
  const endRow = () => {
    endField();
    // Skip blank lines (a single empty field).
    if (!(row.length === 1 && row[0].trim() === "")) rows.push(row);
    row = [];
  };

  while (i < input.length) {
    const c = input[i];
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
      } else {
        field += c;
      }
      i++;
      continue;
    }
    if (c === '"' && field.trim() === "") {
      field = "";
      quoted = true;
    } else if (c === sep) {
      endField();
    } else if (c === "\r" || c === "\n") {
      endRow();
      if (c === "\r" && input[i + 1] === "\n") i++;
    } else {
      field += c;
    }
    i++;
  }
  if (quoted) {
    warnings.push("The file ends inside a quoted value. The last row may be incomplete.");
  }
  if (field !== "" || row.length > 0) endRow();

  // Rows can have different lengths; pad so every row has every column.
  const width = Math.max(0, ...rows.map((r) => r.length));
  for (const r of rows) while (r.length < width) r.push("");

  return { rows, delimiter: sep, warnings };
}

/** Reads a File as text, rejecting files that are too big or not text. */
export async function readTextFile(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(
      `That file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is ${MAX_FILE_BYTES / 1024 / 1024} MB.`,
    );
  }
  const text = await file.text();
  if (text.includes("\u0000")) {
    throw new Error(
      "That doesn’t look like a CSV file. Export your statement as CSV and try again.",
    );
  }
  return text;
}
