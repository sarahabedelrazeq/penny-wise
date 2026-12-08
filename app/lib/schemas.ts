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

export const TransactionSchema = z
  .discriminatedUnion("type", [
    z.object({
      type: z.enum(["income", "expense"]),
      ...shared,
      categoryId: optionalUuid,
    }),
    z.object({
      type: z.literal("transfer"),
      ...shared,
      toAccountId: z.uuid("Pick the account to transfer to"),
    }),
  ])
  .refine((t) => t.type !== "transfer" || t.toAccountId !== t.accountId, {
    path: ["toAccountId"],
    message: "Pick a different account than the one you transfer from",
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

/** What's printed on a bill or receipt. Every field is optional. */
export const ReceiptDetailsSchema = z.object({
  vendor: optionalText(80),
  issuedOn: z
    .union([z.literal(""), z.iso.date("Pick a valid date")])
    .transform((v) => v || null),
  amount: z
    .union([z.literal(""), amount])
    .transform((v) => (v === "" ? null : v)),
});

export type ReceiptDetails = z.infer<typeof ReceiptDetailsSchema>;

/** Filters read from the URL on /transactions. Bad values are dropped. */
export const FiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  type: z.enum(["income", "expense", "transfer"]).optional().catch(undefined),
  account: z.uuid().optional().catch(undefined),
  category: z.uuid().optional().catch(undefined),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  page: z.coerce.number().int().min(1).optional().catch(undefined),
});

export type Filters = z.infer<typeof FiltersSchema>;

/** Turns Next.js searchParams (string | string[]) into plain strings. */
export function parseFilters(
  params: Record<string, string | string[] | undefined>,
): Filters {
  const flat = Object.fromEntries(
    Object.entries(params).map(([k, v]) => [
      k,
      (Array.isArray(v) ? v[0] : v) || undefined,
    ]),
  );
  return FiltersSchema.parse(flat);
}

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
