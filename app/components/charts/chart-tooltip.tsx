"use client";

/** Tooltip box shared by all charts: a title and label/value rows. */
export default function ChartTooltip({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; value: string; color?: string }[];
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <p className="mb-1 font-medium">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-zinc-500">
            {r.color && (
              <span aria-hidden className="size-2 rounded-sm" style={{ background: r.color }} />
            )}
            {r.label}
          </span>
          <span className="font-medium tabular-nums">{r.value}</span>
        </p>
      ))}
    </div>
  );
}
