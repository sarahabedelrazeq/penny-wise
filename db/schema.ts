import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";

// ---------------------------------------------------------------------------
// Auth.js tables (shape required by @auth/drizzle-adapter).
// Sessions are JWT-based, so no `session` / `verificationToken` tables.
// ---------------------------------------------------------------------------

export const users = pgTable("user", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("emailVerified", { mode: "date" }),
  image: text("image"),
});

// Note: "account" here is the Google login link, not a money account.
export const accounts = pgTable(
  "account",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [
    primaryKey({ columns: [account.provider, account.providerAccountId] }),
  ],
);

// ---------------------------------------------------------------------------
// App tables
// ---------------------------------------------------------------------------

/** Where money lives: a wallet, a bank account, a card… */
export const financialAccounts = pgTable(
  "financial_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex("financial_accounts_user_name_uq").on(t.userId, t.name)],
);

export const categoryType = pgEnum("category_type", ["income", "expense"]);

/** User-defined categories. Each one belongs to either income or expense. */
export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: categoryType("type").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("categories_user_type_name_uq").on(t.userId, t.type, t.name),
  ],
);

export const importSource = pgEnum("import_source", ["csv", "paste", "manual"]);
export const importStatus = pgEnum("import_status", ["completed", "failed", "undone"]);

/**
 * One row per import attempt (successful or not), for the import history.
 * Transactions point back to their batch, so a whole import can be undone.
 */
export const importBatches = pgTable(
  "import_batches",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: uuid("account_id").references(() => financialAccounts.id, {
      onDelete: "set null",
    }),
    source: importSource("source").notNull(),
    fileName: text("file_name"),
    /** Rows the user chose to import. */
    rowCount: integer("row_count").notNull(),
    /** Transactions actually saved (0 when the import failed). */
    importedCount: integer("imported_count").notNull().default(0),
    status: importStatus("status").notNull(),
    /** Why the import failed, in plain words. */
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
  },
  (t) => [index("import_batches_user_created_idx").on(t.userId, t.createdAt.desc())],
);

export const transactionType = pgEnum("transaction_type", [
  "income",
  "expense",
  "transfer",
]);

/**
 * One row per transaction.
 * - income / expense: `accountId` is the account, `categoryId` is optional.
 * - transfer: money moves from `accountId` to `toAccountId`. It has no
 *   category and is never counted as income or expense.
 */
export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: transactionType("type").notNull(),
    // Stored in minor units (cents) to avoid floating-point rounding.
    amountCents: integer("amount_cents").notNull(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => financialAccounts.id, { onDelete: "restrict" }),
    toAccountId: uuid("to_account_id").references(() => financialAccounts.id, {
      onDelete: "restrict",
    }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    description: text("description"),
    note: text("note"),
    /** Set when the transaction came from an import. */
    importBatchId: uuid("import_batch_id").references(() => importBatches.id, {
      onDelete: "set null",
    }),
    occurredOn: date("occurred_on", { mode: "string" })
      .notNull()
      .default(sql`CURRENT_DATE`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("transactions_user_occurred_idx").on(t.userId, t.occurredOn.desc()),
    index("transactions_account_idx").on(t.accountId),
    index("transactions_to_account_idx").on(t.toAccountId),
    index("transactions_category_idx").on(t.categoryId),
    index("transactions_import_batch_idx").on(t.importBatchId),
    check("transactions_amount_positive", sql`${t.amountCents} > 0`),
    // Transfers need a different destination and no category;
    // income/expense must not have a destination.
    check(
      "transactions_transfer_shape",
      sql`(${t.type} = 'transfer'
            AND ${t.toAccountId} IS NOT NULL
            AND ${t.toAccountId} <> ${t.accountId}
            AND ${t.categoryId} IS NULL)
          OR (${t.type} <> 'transfer' AND ${t.toAccountId} IS NULL)`,
    ),
  ],
);

export type FinancialAccount = typeof financialAccounts.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type TransactionType = (typeof transactionType.enumValues)[number];
export type CategoryType = (typeof categoryType.enumValues)[number];
export type ImportBatch = typeof importBatches.$inferSelect;
