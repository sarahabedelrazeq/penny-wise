import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

/**
 * Returns the signed-in user's id, or redirects to /login.
 * Every data function calls this and filters by `userId`, so a user can
 * only ever read or change their own rows.
 */
export const verifySession = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return { userId: session.user.id, user: session.user };
});
