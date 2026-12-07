"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAccount, deleteAccount, UserError } from "@/app/lib/dal";
import { NameSchema, type FormState } from "@/app/lib/schemas";

export async function addAccount(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = NameSchema.safeParse(formData.get("name") ?? "");
  if (!parsed.success) {
    return { errors: { name: parsed.error.issues.map((i) => i.message) } };
  }
  try {
    await createAccount(parsed.data);
  } catch (e) {
    if (e instanceof UserError) return { errors: { name: [e.message] } };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `Added “${parsed.data}”` };
}

export async function removeAccount(id: string): Promise<FormState> {
  z.uuid().parse(id);
  try {
    await deleteAccount(id);
  } catch (e) {
    if (e instanceof UserError) return { message: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
