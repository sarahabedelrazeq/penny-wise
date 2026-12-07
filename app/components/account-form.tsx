"use client";

import { useActionState } from "react";
import { addAccount } from "@/app/(app)/accounts/actions";
import FieldError from "./field-error";
import { inputClass, primaryButton } from "./ui";

export default function AccountForm() {
  const [state, formAction, pending] = useActionState(addAccount, {});
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <label htmlFor="account-name" className="text-sm font-medium">
        New account
      </label>
      <div className="flex gap-2">
        <input
          id="account-name"
          name="name"
          required
          maxLength={40}
          placeholder="Cash, Bank, Credit card…"
          className={inputClass}
        />
        <button type="submit" disabled={pending} className={primaryButton}>
          Add
        </button>
      </div>
      <FieldError messages={state.errors?.name} />
      {state.ok && (
        <p aria-live="polite" className="text-sm text-green-600">
          {state.message}
        </p>
      )}
    </form>
  );
}
