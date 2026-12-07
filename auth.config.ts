import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

/** Auth.js config. Kept DB-free so the proxy can use it later. */
export default {
  providers: [Google],
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
} satisfies NextAuthConfig;
