import type { DefaultSession } from "next-auth";
import "next-auth/jwt";

import type { AppRole } from "../lib/auth/authorization";

declare module "next-auth" {
  interface User {
    id: string;
    employeeId: string;
    designation: string;
    role: AppRole;
    mustChangePassword: boolean;
  }

  interface Session {
    user: {
      id: string;
      employeeId: string;
      designation: string;
      role: AppRole;
      mustChangePassword: boolean;
      sessionId: string;
      sessionValid: boolean;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    employeeId: string;
    designation: string;
    role: AppRole;
    mustChangePassword: boolean;
    sessionId?: string;
    sessionValid?: boolean;
  }
}
