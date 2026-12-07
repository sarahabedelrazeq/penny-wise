"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createCategory, deleteCategory, UserError } from "@/app/lib/dal";
import {
  CategorySchema,
  formValues,
  type FormState,
} from "@/app/lib/schemas";

export async function addCategory(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = CategorySchema.safeParse(values);
  if (!parsed.success) {
    return { values, errors: z.flattenError(parsed.error).fieldErrors };
  }
  try {
    await createCategory(parsed.data.type, parsed.data.name);
  } catch (e) {
    if (e instanceof UserError) return { values, errors: { name: [e.message] } };
    throw e;
  }
  revalidatePath("/", "layout");
  // Keep the chosen type so adding several in a row is quick.
  return { ok: true, values: { type: parsed.data.type } };
}

export async function removeCategory(id: string): Promise<FormState> {
  z.uuid().parse(id);
  await deleteCategory(id);
  revalidatePath("/", "layout");
  return { ok: true };
}
