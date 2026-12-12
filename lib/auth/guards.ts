import { redirect } from "next/navigation";
import { cache } from "react";

import type { AppRole } from "./authorization";

export type AuthenticatedUser = {
  id: string;
  employeeId: string;
  name: string;
  designation: string;
  role: AppRole;
  mustChangePassword: boolean;
  sessionId?: string;
};

export type AuthorizationFailure =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "PASSWORD_CHANGE_REQUIRED";

export class AuthorizationError extends Error {
  constructor(readonly code: AuthorizationFailure) {
    super(code);
    this.name = "AuthorizationError";
  }
}

export function evaluateUserAccess(
  user: AuthenticatedUser | null,
  options: {
    allowPasswordChange?: boolean;
    roles?: readonly AppRole[];
  } = {},
): AuthenticatedUser {
  if (!user) {
    throw new AuthorizationError("UNAUTHENTICATED");
  }
  if (user.mustChangePassword && !options.allowPasswordChange) {
    throw new AuthorizationError("PASSWORD_CHANGE_REQUIRED");
  }
  if (options.roles && !options.roles.includes(user.role)) {
    throw new AuthorizationError("FORBIDDEN");
  }
  return user;
}

const currentSession = cache(async () => {
  const { auth } = await import("../../auth");
  return auth();
});

export async function requireUser(
  options: { allowPasswordChange?: boolean } = {},
): Promise<AuthenticatedUser & { sessionId: string }> {
  const session = await currentSession();
  const user = session?.user;

  if (
    !user?.id ||
    !user.employeeId ||
    !user.name ||
    !user.designation ||
    !user.sessionId ||
    !user.sessionValid ||
    (user.role !== "ADMIN" && user.role !== "CS_EXECUTIVE")
  ) {
    redirect("/login");
  }

  if (user.mustChangePassword && !options.allowPasswordChange) {
    redirect("/change-password");
  }

  return user as AuthenticatedUser & { sessionId: string };
}

export async function requireRole(
  roles: readonly AppRole[],
): Promise<AuthenticatedUser & { sessionId: string }> {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    redirect("/workspace/support-desk?notice=forbidden");
  }
  return user;
}
