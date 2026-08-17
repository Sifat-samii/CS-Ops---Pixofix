import { describe, expect, it } from "vitest";

import {
  changePasswordSchema,
  loginSchema,
  normalizeEmployeeId,
} from "../../lib/auth/validation";

describe("authentication validation", () => {
  it("normalizes employee IDs before matching", () => {
    expect(normalizeEmployeeId(" ２０６１ ")).toBe("2061");
    expect(loginSchema.parse({ employeeId: " 2061 ", password: "secret" })).toEqual({
      employeeId: "2061",
      password: "secret",
    });
  });

  it("rejects malformed credentials without accepting email", () => {
    expect(
      loginSchema.safeParse({ employeeId: "admin@example.com", password: "secret" })
        .success,
    ).toBe(false);
    expect(loginSchema.safeParse({ employeeId: "2061", password: "" }).success).toBe(
      false,
    );
  });

  it("requires a confirmed 8-character password without a symbol", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassw0rd",
        newPassword: "weak",
        confirmPassword: "weak",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassw0rd",
        newPassword: "Pa0rd1x",
        confirmPassword: "Pa0rd1x",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassw0rd",
        newPassword: "Passw0rd",
        confirmPassword: "Different1",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassw0rd",
        newPassword: "Passw0rd",
        confirmPassword: "Passw0rd",
      }).success,
    ).toBe(true);
  });
});
