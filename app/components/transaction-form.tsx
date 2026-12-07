"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/lib/schemas";
import FieldError from "./field-error";
import {
  inputClass,
  labelClass,
  primaryButton,
  secondaryButton,
} from "./ui";

type Option = { id: string; name: string };
type CategoryOption = Option & { type: "income" | "expense" };
type TxType = "expense" | "income" | "transfer";

const TYPES: { value: TxType; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Transfer" },
];

export default function TransactionForm({
  action,
  accounts,
  categories,
  initial,
  submitLabel,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  accounts: Option[];
  categories: CategoryOption[];
  initial: Record<string, string>;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  // After a failed submit, show what the user typed, not the original values.
  const v = state.values ?? initial;
  const [type, setType] = useState<TxType>((initial.type as TxType) ?? "expense");
  const errors = state.errors ?? {};
  const isTransfer = type === "transfer";
  const typeCategories = categories.filter((c) => c.type === type);

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      <fieldset className="sm:col-span-2">
        <legend className={labelClass}>Type</legend>
        <div className="grid grid-cols-3 gap-2">
          {TYPES.map((t) => (
            <label
              key={t.value}
              className="cursor-pointer rounded-lg border border-zinc-300 px-3 py-2 text-center text-sm has-checked:border-zinc-900 has-checked:bg-zinc-900 has-checked:text-white dark:border-zinc-700 dark:has-checked:border-zinc-100 dark:has-checked:bg-zinc-100 dark:has-checked:text-zinc-900"
            >
              <input
                type="radio"
                name="type"
                value={t.value}
                checked={type === t.value}
                onChange={() => setType(t.value)}
                className="sr-only"
              />
              {t.label}
            </label>
          ))}
        </div>
        {isTransfer && (
          <p className="mt-2 text-sm text-zinc-500">
            Moves money between your own accounts. It doesn’t count as income or
            expense.
          </p>
        )}
      </fieldset>

      <div>
        <label htmlFor="amount" className={labelClass}>
          Amount
        </label>
        <input
          id="amount"
          name="amount"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0.01"
          required
          placeholder="0.00"
          defaultValue={v.amount}
          aria-describedby="amount-error"
          className={inputClass}
        />
        <FieldError id="amount-error" messages={errors.amount} />
      </div>

      <div>
        <label htmlFor="occurredOn" className={labelClass}>
          Date
        </label>
        <input
          id="occurredOn"
          name="occurredOn"
          type="date"
          required
          defaultValue={v.occurredOn}
          className={inputClass}
        />
        <FieldError messages={errors.occurredOn} />
      </div>

      <div>
        <label htmlFor="accountId" className={labelClass}>
          {isTransfer ? "From account" : "Account"}
        </label>
        <select
          id="accountId"
          name="accountId"
          required
          defaultValue={v.accountId ?? accounts[0]?.id}
          className={inputClass}
        >
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <FieldError messages={errors.accountId} />
      </div>

      {isTransfer ? (
        <div>
          <label htmlFor="toAccountId" className={labelClass}>
            To account
          </label>
          <select
            id="toAccountId"
            name="toAccountId"
            required
            defaultValue={v.toAccountId ?? ""}
            className={inputClass}
          >
            <option value="" disabled>
              Choose…
            </option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <FieldError messages={errors.toAccountId} />
        </div>
      ) : (
        <div>
          <label htmlFor="categoryId" className={labelClass}>
            Category
          </label>
          {/* Remount when the type changes so a stale category isn't kept. */}
          <select
            key={type}
            id="categoryId"
            name="categoryId"
            defaultValue={
              typeCategories.some((c) => c.id === v.categoryId)
                ? v.categoryId
                : ""
            }
            className={inputClass}
          >
            <option value="">Uncategorized</option>
            {typeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <FieldError messages={errors.categoryId} />
          <p className="mt-1 text-sm text-zinc-500">
            <Link href="/categories" className="underline">
              Manage categories
            </Link>
          </p>
        </div>
      )}

      <div className="sm:col-span-2">
        <label htmlFor="description" className={labelClass}>
          Description <span className="text-zinc-500">(optional)</span>
        </label>
        <input
          id="description"
          name="description"
          maxLength={100}
          placeholder="Groceries, March salary…"
          defaultValue={v.description}
          className={inputClass}
        />
        <FieldError messages={errors.description} />
      </div>

      <div className="sm:col-span-2">
        <label htmlFor="note" className={labelClass}>
          Notes <span className="text-zinc-500">(optional)</span>
        </label>
        <textarea
          id="note"
          name="note"
          rows={3}
          maxLength={500}
          defaultValue={v.note}
          className={inputClass}
        />
        <FieldError messages={errors.note} />
      </div>

      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Saving…" : submitLabel}
        </button>
        <Link href="/transactions" className={secondaryButton}>
          Cancel
        </Link>
        {state.message && (
          <p role="alert" className="text-sm text-red-600">
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
