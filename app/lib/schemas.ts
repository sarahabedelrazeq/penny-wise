import { z } from "zod";

/** Empty form fields arrive as "" — treat them as "not set". */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters`)
    .transform((v) => v || null);

const optionalUuid = z
  .union([z.uuid(), z.literal("")])
  .transform((v) => v || null);

const amount = z.coerce
  .number({ error: "Enter an amount" })
  .positive("Amount must be greater than 0")
  .max(10_000_000, "Amount is too large") // stays within a Postgres integer in cents
  .transform((v) => Math.round(v * 100)); // → cents

const shared = {
  amount, // in cents after parsing
  accountId: z.uuid("Pick an account"),
  occurredOn: z.iso.date("Pick a valid date"),
  description: optionalText(100),
  note: optionalText(500),
};

export const TransactionSchema = z.object({
  type: z.enum(["income", "expense"]),
  ...shared,
  categoryId: optionalUuid,
});

export type TransactionInput = z.infer<typeof TransactionSchema>;

export const NameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(40, "Keep it under 40 characters");

export const CategorySchema = z.object({
  type: z.enum(["income", "expense"], "Pick income or expense"),
  name: NameSchema,
});

export type FieldErrors = Record<string, string[] | undefined>;
export type FormState = {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors;
  values?: Record<string, string>;
};

export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  formData.forEach((v, k) => {
    if (typeof v === "string" && !k.startsWith("$")) values[k] = v;
  });
  return values;
}
