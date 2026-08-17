import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";

import { authenticateCredentials } from "./lib/auth/credentials";
import { getPrismaClient } from "./lib/prisma";
import {
  createAuthSession,
  revokeAuthSession,
  touchAuthSession,
} from "./lib/auth/sessions";
import { snapshotFirstAttendanceLogin } from "./lib/attendance/server/attendance-service";

export const {
  handlers,
  auth,
  signIn,
  signOut,
  unstable_update: updateSession,
} = NextAuth({
  secret: process.env.AUTH_SECRET,
  trustHost: process.env.AUTH_TRUST_HOST === "true",
  pages: { signIn: "/login" },
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60,
    updateAge: 15 * 60,
  },
  jwt: {
    maxAge: 8 * 60 * 60,
  },
  providers: [
    Credentials({
      credentials: {
        employeeId: { label: "Employee ID", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const rateLimitSecret = process.env.AUTH_RATE_LIMIT_SECRET;
        if (!rateLimitSecret) {
          throw new Error("AUTH_RATE_LIMIT_SECRET is required");
        }
        const result = await authenticateCredentials(
          getPrismaClient(),
          {
            employeeId: String(credentials.employeeId ?? ""),
            password: String(credentials.password ?? ""),
          },
          { rateLimitSecret },
        );
        if ("ok" in result) {
          return null;
        }
        return result;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        if (!user.id) {
          throw new Error("Authenticated user ID is required");
        }
        token.id = user.id;
        token.employeeId = user.employeeId;
        token.name = user.name;
        token.designation = user.designation;
        token.role = user.role;
        token.mustChangePassword = user.mustChangePassword;
        const created = await createAuthSession(getPrismaClient(), user.id);
        token.sessionId = created.id;
        await snapshotFirstAttendanceLogin(getPrismaClient(), {
          userId: user.id,
          at: new Date(),
        });
      } else if (token.sessionId) {
        const stillActive = await touchAuthSession(
          getPrismaClient(),
          token.sessionId,
        );
        if (!stillActive) {
          token.sessionId = undefined;
        }
      }
      if (
        trigger === "update" &&
        session?.user?.mustChangePassword === false
      ) {
        token.mustChangePassword = false;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id;
      session.user.employeeId = token.employeeId;
      session.user.name = token.name;
      session.user.designation = token.designation;
      session.user.role = token.role;
      session.user.mustChangePassword = token.mustChangePassword;
      return session;
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message && message.token?.sessionId) {
        await revokeAuthSession(getPrismaClient(), message.token.sessionId);
      }
    },
  },
});
