"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/lib/schemas";
import FieldError from "../field-error";
import { inputClass, labelClass, primaryButton } from "../ui";

/** The bill's vendor, date and total. All optional. */
export default function ReceiptDetailsForm({
  action,
  initial,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial: { vendor: string; issuedOn: string; amount: string };
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = state.values ?? initial;
  const err = state.errors ?? {};

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div>
        <label htmlFor="vendor" className={labelClass}>
          Vendor
        </label>
        <input
          id="vendor"
          name="vendor"
          defaultValue={v.vendor}
          maxLength={80}
          placeholder="Who issued it"
          aria-describedby="vendor-error"
          className={inputClass}
        />
        <FieldError id="vendor-error" messages={err.vendor} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="issuedOn" className={labelClass}>
            Date on the bill
          </label>
          <input
            id="issuedOn"
            name="issuedOn"
            type="date"
            defaultValue={v.issuedOn}
            aria-describedby="issuedOn-error"
            className={inputClass}
          />
          <FieldError id="issuedOn-error" messages={err.issuedOn} />
        </div>
        <div>
          <label htmlFor="amount" className={labelClass}>
            Total
          </label>
          <input
            id="amount"
            name="amount"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={v.amount}
            aria-describedby="amount-error"
            className={`${inputClass} font-mono`}
          />
          <FieldError id="amount-error" messages={err.amount} />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Saving…" : "Save details"}
        </button>
        {state.message && (
          <p role={state.ok ? "status" : "alert"} className={`text-sm ${state.ok ? "text-green-700 dark:text-green-500" : "text-red-600"}`}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
