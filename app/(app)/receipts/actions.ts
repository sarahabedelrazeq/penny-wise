"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { receiptContext } from "@/app/lib/dal";
import {
  deleteReceipt,
  replaceReceiptFile,
  updateReceiptDetails,
  uploadReceipt,
  type Result,
} from "@/app/lib/receipts/service";
import { formValues, ReceiptDetailsSchema, type FormState } from "@/app/lib/schemas";
import { StorageNotConfiguredError } from "@/app/lib/storage";

const optionalId = z.union([z.uuid(), z.literal(""), z.null()]).transform((v) => v || null);

/** Storage being down shouldn't show the error page: say so and keep the form. */
async function safely<T extends object>(run: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await run();
  } catch (e) {
    console.error("[receipts]", e);
    return {
      ok: false,
      message:
        e instanceof StorageNotConfiguredError
          ? e.message
          : "Couldn’t save the file. Check your connection and try again.",
    };
  }
}

const fileFrom = (formData: FormData) => {
  const file = formData.get("file");
  return file instanceof File ? file : null;
};

/** One file per call, so a failed file doesn't stop the others. */
export async function uploadReceiptAction(formData: FormData): Promise<Result<{ id: string }>> {
  const file = fileFrom(formData);
  if (!file) return { ok: false, message: "Choose a file to upload." };
  const transactionId = optionalId.safeParse(formData.get("transactionId"));
  if (!transactionId.success) return { ok: false, message: "That transaction doesn’t exist." };

  const ctx = await receiptContext();
  const result = await safely(() => uploadReceipt(ctx, file, transactionId.data));
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function replaceReceiptAction(id: string, formData: FormData): Promise<Result> {
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "Receipt not found." };
  const file = fileFrom(formData);
  if (!file) return { ok: false, message: "Choose a file to upload." };

  const ctx = await receiptContext();
  const result = await safely(() => replaceReceiptFile(ctx, id, file));
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function saveReceiptDetails(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = ReceiptDetailsSchema.safeParse(values);
  if (!parsed.success) {
    return {
      values,
      errors: z.flattenError(parsed.error).fieldErrors,
      message: "Please fix the highlighted fields.",
    };
  }
  if (!z.uuid().safeParse(id).success) return { values, message: "Receipt not found." };

  const result = await updateReceiptDetails(await receiptContext(), id, parsed.data);
  if (!result.ok) return { values, message: result.message };
  revalidatePath("/", "layout");
  return { ok: true, values, message: "Saved." };
}

export async function removeReceipt(id: string): Promise<FormState> {
  if (!z.uuid().safeParse(id).success) return { message: "Receipt not found." };
  const result = await deleteReceipt(await receiptContext(), id);
  if (!result.ok) return { message: result.message };
  revalidatePath("/", "layout");
  redirect("/receipts");
}
