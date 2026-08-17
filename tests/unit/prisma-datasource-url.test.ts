import { describe, expect, it } from "vitest";

import { resolvePrismaDatasourceUrl } from "../../lib/prisma-datasource-url";

describe("Prisma CLI datasource URL", () => {
  it("prefers TEST_DATABASE_URL over migration and generic URLs", () => {
    expect(
      resolvePrismaDatasourceUrl({
        DATABASE_URL: "postgresql://generic/db",
        MIGRATION_DATABASE_URL: "postgresql://migration/db",
        TEST_DATABASE_URL: "postgresql://test/db",
      }),
    ).toBe("postgresql://test/db");
  });

  it("uses MIGRATION_DATABASE_URL when TEST_DATABASE_URL is unset", () => {
    expect(
      resolvePrismaDatasourceUrl({
        DATABASE_URL: "postgresql://generic/db",
        MIGRATION_DATABASE_URL: "postgresql://migration/db",
      }),
    ).toBe("postgresql://migration/db");
  });

  it("ignores empty TEST_DATABASE_URL so local migrate can use MIGRATION_DATABASE_URL", () => {
    expect(
      resolvePrismaDatasourceUrl({
        MIGRATION_DATABASE_URL: "postgresql://migration/db",
        TEST_DATABASE_URL: "",
      }),
    ).toBe("postgresql://migration/db");
  });

  it("does not read APP_DATABASE_URL", () => {
    expect(
      resolvePrismaDatasourceUrl({
        APP_DATABASE_URL: "postgresql://app/db",
      }),
    ).toBeUndefined();
  });
});
