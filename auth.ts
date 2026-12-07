import NextAuth from "next-auth";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import authConfig from "@/auth.config";
import { db } from "@/db";
import {
  accounts,
  categories,
  financialAccounts,
  users,
} from "@/db/schema";

const STARTER_CATEGORIES = {
  expense: ["Food", "Transport", "Bills", "Shopping", "Health", "Fun", "Other"],
  income: ["Salary", "Freelance", "Gifts", "Other"],
} as const;

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
  }),
  events: {
    // First sign-in: give the user something to start with.
    async createUser({ user }) {
      if (!user.id) return;
      const userId = user.id;
      await db.insert(financialAccounts).values({ userId, name: "Cash" });
      await db.insert(categories).values(
        Object.entries(STARTER_CATEGORIES).flatMap(([type, names]) =>
          names.map((name) => ({
            userId,
            type: type as "income" | "expense",
            name,
          })),
        ),
      );
    },
  },
});
