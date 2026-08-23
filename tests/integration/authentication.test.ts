import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import {
  authenticateCredentials,
  INVALID_CREDENTIALS_MESSAGE,
} from "../../lib/auth/credentials";
import { changePassword } from "../../lib/auth/password";

const rateLimitSecret = "integration-only-rate-limit-secret-32-bytes";
const validPassword = "Valid-Employee-Password-2026!";

describe("credentials authentication and password changes", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, { migrationsPath: "prisma/migrations" });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  beforeEach(async () => {
    await bridge.resetDb();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("authenticates only active users and returns the signed-session claims", async () => {
    await createUser(prisma, {
      employeeId: "2061",
      mustChangePassword: true,
      password: validPassword,
      role: "ADMIN",
      status: "ACTIVE",
    });

    await expect(
      authenticateCredentials(
        prisma,
        { employeeId: " ２０６１ ", password: validPassword },
        { rateLimitSecret },
      ),
    ).resolves.toMatchObject({
      employeeId: "2061",
      name: "User 2061",
      designation: "Administrator",
      role: "ADMIN",
      mustChangePassword: true,
    });
  });

  it("uses one generic failure for unknown, disabled, and wrong-password accounts", async () => {
    await createUser(prisma, {
      employeeId: "3001",
      password: validPassword,
      role: "CS_EXECUTIVE",
      status: "DISABLED",
    });

    for (const credentials of [
      { employeeId: "9999", password: validPassword },
      { employeeId: "3001", password: validPassword },
      { employeeId: "3001", password: "Wrong-Employee-Password-2026!" },
    ]) {
      await expect(
        authenticateCredentials(prisma, credentials, { rateLimitSecret }),
      ).resolves.toEqual({
        ok: false,
        message: INVALID_CREDENTIALS_MESSAGE,
      });
    }
  });

  it("durably locks repeated failures and recovers after the lock expires", async () => {
    await createUser(prisma, {
      employeeId: "4100",
      password: validPassword,
      role: "CS_EXECUTIVE",
      status: "ACTIVE",
    });
    const startedAt = new Date("2026-08-16T00:00:00.000Z");

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await authenticateCredentials(
        prisma,
        { employeeId: "4100", password: "Wrong-Employee-Password-2026!" },
        { now: startedAt, rateLimitSecret },
      );
    }

    await expect(
      authenticateCredentials(
        prisma,
        { employeeId: "4100", password: validPassword },
        { now: new Date("2026-08-16T00:01:00.000Z"), rateLimitSecret },
      ),
    ).resolves.toEqual({
      ok: false,
      message: INVALID_CREDENTIALS_MESSAGE,
    });
    await expect(prisma.loginThrottle.count()).resolves.toBe(1);
    await expect(prisma.loginThrottle.findFirst()).resolves.not.toMatchObject({
      key: "4100",
    });

    await expect(
      authenticateCredentials(
        prisma,
        { employeeId: "4100", password: validPassword },
        { now: new Date("2026-08-16T00:16:00.000Z"), rateLimitSecret },
      ),
    ).resolves.toMatchObject({ employeeId: "4100" });
    await expect(prisma.loginThrottle.count()).resolves.toBe(0);
  }, 15_000);

  it("does not lose concurrent failed login attempts", async () => {
    await createUser(prisma, {
      employeeId: "4200",
      password: validPassword,
      role: "CS_EXECUTIVE",
      status: "ACTIVE",
    });
    const attemptedAt = new Date("2026-08-16T00:00:00.000Z");

    await Promise.all(
      Array.from({ length: 5 }, () =>
        authenticateCredentials(
          prisma,
          {
            employeeId: "4200",
            password: "Wrong-Employee-Password-2026!",
          },
          { now: attemptedAt, rateLimitSecret },
        ),
      ),
    );

    await expect(prisma.loginThrottle.findFirstOrThrow()).resolves.toMatchObject({
      failedAttempts: 5,
      lockedUntil: new Date("2026-08-16T00:15:00.000Z"),
    });
  });

  it("changes the password with an atomic audit and clears the forced-change flag", async () => {
    const user = await createUser(prisma, {
      employeeId: "5100",
      mustChangePassword: true,
      password: validPassword,
      role: "CS_EXECUTIVE",
      status: "ACTIVE",
    });

    await expect(
      changePassword(prisma, user.id, {
        currentPassword: validPassword,
        newPassword: "Replacement-Employee-Password-2026!",
        confirmPassword: "Replacement-Employee-Password-2026!",
      }),
    ).resolves.toEqual({ ok: true });

    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
    ).resolves.toMatchObject({ mustChangePassword: false });
    await expect(
      prisma.auditLog.findFirstOrThrow({
        where: { actorId: user.id, action: "PASSWORD_CHANGED" },
      }),
    ).resolves.toMatchObject({
      targetId: user.id,
      details: { algorithm: "argon2id" },
    });
    const credential = await prisma.credential.findUniqueOrThrow({
      where: { userId: user.id },
    });
    await expect(
      argon2.verify(credential.passwordHash, "Replacement-Employee-Password-2026!"),
    ).resolves.toBe(true);
  });

  it("does not mutate or audit when the current password is wrong", async () => {
    const user = await createUser(prisma, {
      employeeId: "5200",
      mustChangePassword: true,
      password: validPassword,
      role: "CS_EXECUTIVE",
      status: "ACTIVE",
    });

    await expect(
      changePassword(prisma, user.id, {
        currentPassword: "Wrong-Employee-Password-2026!",
        newPassword: "Replacement-Employee-Password-2026!",
        confirmPassword: "Replacement-Employee-Password-2026!",
      }),
    ).resolves.toEqual({
      ok: false,
      message: "Current password is incorrect.",
    });
    await expect(prisma.auditLog.count()).resolves.toBe(0);
    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
    ).resolves.toMatchObject({ mustChangePassword: true });
  });
});

async function createUser(
  prisma: PrismaClient,
  input: {
    employeeId: string;
    mustChangePassword?: boolean;
    password: string;
    role: "ADMIN" | "CS_EXECUTIVE";
    status: "ACTIVE" | "DISABLED";
  },
) {
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });

  return prisma.user.create({
    data: {
      employeeId: input.employeeId,
      name: `User ${input.employeeId}`,
      designation: input.role === "ADMIN" ? "Administrator" : "CS Executive",
      role: input.role,
      accountStatus: input.status,
      mustChangePassword: input.mustChangePassword ?? false,
      credential: { create: { passwordHash } },
    },
  });
}
