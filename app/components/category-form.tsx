"use client";

import { useActionState } from "react";
import { addCategory } from "@/app/(app)/categories/actions";
import FieldError from "./field-error";
import { inputClass, primaryButton } from "./ui";

export default function CategoryForm() {
  const [state, formAction, pending] = useActionState(addCategory, {});
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <label htmlFor="category-name" className="text-sm font-medium">
        New category
      </label>
      <div className="flex gap-2">
        <select
          name="type"
          aria-label="Category type"
          defaultValue={state.values?.type ?? "expense"}
          className={`${inputClass} w-auto`}
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
        <input
          id="category-name"
          name="name"
          required
          maxLength={40}
          placeholder="Groceries, Rent, Salary…"
          defaultValue={state.ok ? "" : state.values?.name}
          className={inputClass}
        />
        <button type="submit" disabled={pending} className={primaryButton}>
          Add
        </button>
      </div>
      <FieldError messages={state.errors?.type} />
      <FieldError messages={state.errors?.name} />
    </form>
  );
}
