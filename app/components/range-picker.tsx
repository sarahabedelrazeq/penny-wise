"use client";

import Form from "next/form";
import { useRef, useState } from "react";
import { RANGE_PRESETS, type RangeKey } from "@/app/lib/date-range";
import { inputClass, primaryButton } from "./ui";

/** Date range filter. Presets apply at once; "Custom" shows two date inputs. */
export default function RangePicker({
  range,
  from,
  to,
}: {
  range: RangeKey;
  from: string;
  to: string;
}) {
  const [key, setKey] = useState<RangeKey>(range);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <Form
      ref={formRef}
      action="/dashboard"
      className="flex flex-wrap items-end gap-2"
    >
      <div>
        <label htmlFor="range" className="mb-1 block text-sm font-medium">
          Period
        </label>
        <select
          id="range"
          name="range"
          value={key}
          onChange={(e) => {
            const next = e.target.value as RangeKey;
            setKey(next);
            if (next !== "custom") {
              // Wait for React to drop the custom date inputs, then submit.
              queueMicrotask(() => formRef.current?.requestSubmit());
            }
          }}
          className={`${inputClass} w-auto`}
        >
          {RANGE_PRESETS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      {key === "custom" && (
        <>
          <div>
            <label htmlFor="from" className="mb-1 block text-sm font-medium">
              From
            </label>
            <input
              id="from"
              name="from"
              type="date"
              required
              defaultValue={from}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="to" className="mb-1 block text-sm font-medium">
              To
            </label>
            <input
              id="to"
              name="to"
              type="date"
              required
              defaultValue={to}
              className={inputClass}
            />
          </div>
          <button type="submit" className={primaryButton}>
            Apply
          </button>
        </>
      )}
    </Form>
  );
}
