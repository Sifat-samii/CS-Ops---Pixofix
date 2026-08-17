import { describe, expect, it } from "vitest";

import {
  AuthorizationError,
  evaluateUserAccess,
  type AuthenticatedUser,
} from "../../lib/auth/guards";

const admin: AuthenticatedUser = {
  id: "admin-id",
  employeeId: "2061",
  name: "Admin User",
  designation: "Administrator",
  role: "ADMIN",
  mustChangePassword: false,
};

describe("server authorization guards", () => {
  it("requires authentication", () => {
    expect(() => evaluateUserAccess(null)).toThrow(
      new AuthorizationError("UNAUTHENTICATED"),
    );
  });

  it("requires password change before protected application access", () => {
    expect(() =>
      evaluateUserAccess({ ...admin, mustChangePassword: true }),
    ).toThrow(new AuthorizationError("PASSWORD_CHANGE_REQUIRED"));
    expect(
      evaluateUserAccess(
        { ...admin, mustChangePassword: true },
        { allowPasswordChange: true },
      ),
    ).toMatchObject({ employeeId: "2061" });
  });

  it("returns forbidden for a role mismatch", () => {
    expect(() =>
      evaluateUserAccess(admin, { roles: ["CS_EXECUTIVE"] }),
    ).toThrow(new AuthorizationError("FORBIDDEN"));
  });
});
