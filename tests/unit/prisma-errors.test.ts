import { describe, expect, it } from "vitest";

import { isUniqueConstraintViolation } from "../../lib/prisma-errors";

describe("Prisma unique constraint matching", () => {
  it("matches the field list returned by older Prisma adapters", () => {
    const error = { code: "P2002", meta: { target: ["employeeId"] } };
    expect(isUniqueConstraintViolation(error, "employeeId")).toBe(true);
    expect(isUniqueConstraintViolation(error, "email")).toBe(false);
  });

  it("matches a named PostgreSQL index returned by Prisma 7.10", () => {
    const error = {
      code: "P2002",
      meta: {
        driverAdapterError: {
          cause: { constraint: { index: "Shift_name_key" } },
        },
      },
    };
    expect(isUniqueConstraintViolation(error, "name")).toBe(true);
    expect(isUniqueConstraintViolation(error, "email")).toBe(false);
  });

  it("does not treat unrelated errors as unique violations", () => {
    expect(isUniqueConstraintViolation({ code: "P2003" }, "name")).toBe(false);
  });
});
