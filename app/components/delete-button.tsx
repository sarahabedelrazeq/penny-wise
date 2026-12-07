"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/lib/schemas";

/** A delete button that asks first and shows the server's error, if any. */
export default function DeleteButton({
  action,
  label = "Delete",
  confirmMessage,
  className = "rounded px-2 py-1 text-sm text-zinc-500 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800",
}: {
  action: () => Promise<FormState>;
  label?: string;
  confirmMessage: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState<FormState>(
    () => action(),
    {},
  );

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!confirm(confirmMessage)) e.preventDefault();
      }}
      className="flex flex-col items-end"
    >
      <button type="submit" disabled={pending} className={className}>
        {pending ? "Deleting…" : label}
      </button>
      {state.message && !state.ok && (
        <p role="alert" className="mt-1 max-w-xs text-right text-sm text-red-600">
          {state.message}
        </p>
      )}
    </form>
  );
}
