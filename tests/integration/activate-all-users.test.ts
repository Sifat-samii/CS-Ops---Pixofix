import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { authenticateCredentials } from "../../lib/auth/credentials";
import { activateAllUsersWithSharedPassword } from "../../scripts/activate-all-users";

const rateLimitSecret = "integration-only-rate-limit-secret-32-bytes";
const sharedPassword = "Password12345";

describe("activate all users with a shared password", () => {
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

  it("makes pending and disabled people active and able to sign in", async () => {
    const pending = await prisma.user.create({
      data: {
        employeeId: "1510",
        name: "Pending Exec",
        designation: "Executive",
        role: "CS_EXECUTIVE",
        accountStatus: "PENDING_ACTIVATION",
      },
    });
    const disabled = await prisma.user.create({
      data: {
        employeeId: "2061",
        name: "Disabled Admin",
        designation: "Administrator",
        role: "ADMIN",
        accountStatus: "DISABLED",
        credential: {
          create: {
            passwordHash: await argon2.hash("OldPassw0rd12", {
              type: argon2.argon2id,
              memoryCost: 65_536,
              timeCost: 3,
              parallelism: 4,
            }),
          },
        },
      },
    });

    await expect(
      activateAllUsersWithSharedPassword(prisma, sharedPassword),
    ).resolves.toBe(2);

    await expect(
      prisma.user.findMany({
        orderBy: { employeeId: "asc" },
        select: { id: true, accountStatus: true, mustChangePassword: true },
      }),
    ).resolves.toEqual([
      {
        id: pending.id,
        accountStatus: "ACTIVE",
        mustChangePassword: false,
      },
      {
        id: disabled.id,
        accountStatus: "ACTIVE",
        mustChangePassword: false,
      },
    ]);

    await expect(
      authenticateCredentials(
        prisma,
        { employeeId: "1510", password: sharedPassword },
        { rateLimitSecret },
      ),
    ).resolves.toMatchObject({
      employeeId: "1510",
      mustChangePassword: false,
    });
    await expect(
      authenticateCredentials(
        prisma,
        { employeeId: "2061", password: sharedPassword },
        { rateLimitSecret },
      ),
    ).resolves.toMatchObject({
      employeeId: "2061",
      mustChangePassword: false,
    });
  });
});
