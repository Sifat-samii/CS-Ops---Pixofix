import { describe, expect, it } from "vitest";

import { assertSharedPassword } from "../../scripts/activate-all-users";

describe("shared user activation password", () => {
  it("accepts the local shared password shape", () => {
    expect(assertSharedPassword("Password12345")).toBe(undefined);
  });

  it("refuses a weak password", () => {
    expect(() => assertSharedPassword("password")).toThrow(/password/i);
  });
});
