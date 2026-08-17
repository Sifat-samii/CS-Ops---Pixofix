import { readFile } from "node:fs/promises";

import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { activateAdminWithCredential } from "../../scripts/bootstrap-admin";
import {
  importEmployeeBatch,
  parseEmployeesCsv,
  type EmployeeSeedRecord,
} from "../../scripts/import-employees";

describe("embedded PostgreSQL Task 2 integration", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, {
      migrationsPath: "prisma/migrations",
    });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  beforeEach(async () => {
    await bridge.resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("applies migrations and imports the complete 15-user seed", async () => {
    const csv = await readFile(
      new URL("../../data/seed/employees.csv", import.meta.url),
      "utf8",
    );

    await expect(
      importEmployeeBatch(prisma, parseEmployeesCsv(csv)),
    ).resolves.toBe(15);
    await expect(prisma.user.count()).resolves.toBe(15);
    await expect(
      prisma.user.count({ where: { joiningDate: null } }),
    ).resolves.toBe(6);
  });

  it("leaves database rows unchanged when a batch has duplicate employee IDs", async () => {
    await prisma.user.create({
      data: employee("9800"),
    });
    const before = await databaseUsers(prisma);

    await expect(
      importEmployeeBatch(prisma, [
        employee("9801"),
        { ...employee("9801"), name: "Duplicate Employee" },
      ]),
    ).rejects.toThrow(/duplicate employee id/i);

    await expect(databaseUsers(prisma)).resolves.toEqual(before);
    await expect(prisma.user.count()).resolves.toBe(1);
  });

  it("leaves database rows unchanged when a batch has an invalid employee ID", async () => {
    await prisma.user.create({
      data: employee("9800"),
    });
    const before = await databaseUsers(prisma);

    await expect(
      importEmployeeBatch(prisma, [
        employee("9802"),
        employee("not-valid"),
      ]),
    ).rejects.toThrow(/employee id/i);

    await expect(databaseUsers(prisma)).resolves.toEqual(before);
    await expect(prisma.user.count()).resolves.toBe(1);
  });

  it("rolls back an earlier upsert when a later database mutation fails", async () => {
    await bridge.pglite.exec(`
      CREATE FUNCTION reject_employee_9999() RETURNS trigger AS $$
      BEGIN
        IF NEW."employeeId" = '9999' THEN
          RAISE EXCEPTION 'forced integration failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;

      CREATE TRIGGER reject_employee_9999
      BEFORE INSERT OR UPDATE ON "User"
      FOR EACH ROW EXECUTE FUNCTION reject_employee_9999();
    `);

    await expect(
      importEmployeeBatch(prisma, [employee("9998"), employee("9999")]),
    ).rejects.toThrow(/forced integration failure/i);

    await expect(
      prisma.user.count({
        where: { employeeId: { in: ["9998", "9999"] } },
      }),
    ).resolves.toBe(0);
  });

  it.each([
    {
      accountStatus: "PENDING_ACTIVATION" as const,
      employeeId: "9901",
      role: "CS_EXECUTIVE" as const,
    },
    {
      accountStatus: "DISABLED" as const,
      employeeId: "9902",
      role: "ADMIN" as const,
    },
  ])(
    "refuses credential activation for $role in $accountStatus status",
    async ({ accountStatus, employeeId, role }) => {
      const user = await prisma.user.create({
        data: {
          accountStatus,
          designation: "Test",
          employeeId,
          joiningDate: null,
          name: "Bootstrap Test",
          role,
        },
      });

      await expect(
        activateAdminWithCredential(prisma, user.id, "test-password-hash"),
      ).rejects.toThrow(/eligible admin/i);

      await expect(
        prisma.user.findUniqueOrThrow({
          where: { id: user.id },
          include: { credential: true },
        }),
      ).resolves.toMatchObject({
        accountStatus,
        credential: null,
        mustChangePassword: false,
      });
      await expect(prisma.auditLog.count()).resolves.toBe(0);
    },
  );
});

function employee(employeeId: string): EmployeeSeedRecord {
  return {
    name: `Integration User ${employeeId}`,
    employeeId,
    designation: "Executive",
    role: "CS_EXECUTIVE",
    joiningDate: null,
  };
}

function databaseUsers(prisma: PrismaClient) {
  return prisma.user.findMany({
    orderBy: { employeeId: "asc" },
    select: {
      accountStatus: true,
      designation: true,
      employeeId: true,
      joiningDate: true,
      mustChangePassword: true,
      name: true,
      role: true,
    },
  });
}
