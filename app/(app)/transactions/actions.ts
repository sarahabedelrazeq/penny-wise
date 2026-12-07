"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createTransaction, UserError } from "@/app/lib/dal";
import {
  formValues,
  TransactionSchema,
  type FormState,
} from "@/app/lib/schemas";

/** Creates a transaction. (`id` is reserved for editing.) */
export async function saveTransaction(
  id: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = TransactionSchema.safeParse(values);
  if (!parsed.success) {
    return {
      values,
      errors: z.flattenError(parsed.error).fieldErrors,
      message: "Please fix the highlighted fields.",
    };
  }

  try {
    await createTransaction(parsed.data);
  } catch (e) {
    if (e instanceof UserError) return { values, message: e.message };
    throw e;
  }

  revalidatePath("/", "layout");
  redirect("/transactions");
}
