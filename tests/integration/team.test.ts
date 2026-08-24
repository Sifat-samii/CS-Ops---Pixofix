import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import {
  authenticateCredentials,
  INVALID_CREDENTIALS_MESSAGE,
} from "../../lib/auth/credentials";
import { TEAM_ERRORS } from "../../lib/team/domain/errors";
import { createAuthSession, revokeAuthSession } from "../../lib/auth/sessions";
import {
  changeTeamRole,
  createTeamUser,
  getTeamProfileStats,
  listTeamMembers,
  resetTeamPassword,
  setTeamAccountStatus,
  updateTeamProfile,
} from "../../lib/team/server/team-service";

const rateLimitSecret = "integration-only-rate-limit-secret-32-bytes";
const tempPassword = "TempPassw0rd12";
const nextPassword = "NextPassw0rd12";

describe("team directory and account administration", () => {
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

  it("creates a user who can sign in and must change password", async () => {
    const admin = await createAdmin(prisma);
    const created = await createTeamUser(prisma, {
      actorId: admin.id,
      employeeId: "1510",
      name: "New Executive",
      designation: "Executive",
      role: "CS_EXECUTIVE",
      password: tempPassword,
      confirmPassword: tempPassword,
      email: "  New.Exec@Pixofix.com ",
      phone: "01711000111",
    });

    expect(created).toMatchObject({
      employeeId: "1510",
      email: "new.exec@pixofix.com",
      phone: "01711000111",
      accountStatus: "ACTIVE",
      mustChangePassword: true,
    });
    await expect(
      authenticateCredentials(
        prisma,
        { employeeId: "1510", password: tempPassword },
        { rateLimitSecret },
      ),
    ).resolves.toMatchObject({
      employeeId: "1510",
      mustChangePassword: true,
    });
    await expect(
      prisma.auditLog.findFirst({ where: { action: "TEAM_USER_CREATED" } }),
    ).resolves.toMatchObject({ actorId: admin.id, targetId: created.id });
  });

  it("leaves row counts unchanged on duplicate employee ID or email", async () => {
    const admin = await createAdmin(prisma);
    await createTeamUser(prisma, {
      actorId: admin.id,
      employeeId: "1511",
      name: "First",
      designation: "Executive",
      role: "CS_EXECUTIVE",
      password: tempPassword,
      confirmPassword: tempPassword,
      email: "shared@pixofix.com",
    });
    const beforeUsers = await prisma.user.count();
    const beforeCredentials = await prisma.credential.count();

    await expect(
      createTeamUser(prisma, {
        actorId: admin.id,
        employeeId: "1511",
        name: "Duplicate ID",
        designation: "Executive",
        role: "CS_EXECUTIVE",
        password: tempPassword,
        confirmPassword: tempPassword,
      }),
    ).rejects.toThrow(TEAM_ERRORS.DUPLICATE_EMPLOYEE_ID);
    await expect(
      createTeamUser(prisma, {
        actorId: admin.id,
        employeeId: "1512",
        name: "Duplicate email",
        designation: "Executive",
        role: "CS_EXECUTIVE",
        password: tempPassword,
        confirmPassword: tempPassword,
        email: "SHARED@pixofix.com",
      }),
    ).rejects.toThrow(TEAM_ERRORS.DUPLICATE_EMAIL);

    await expect(prisma.user.count()).resolves.toBe(beforeUsers);
    await expect(prisma.credential.count()).resolves.toBe(beforeCredentials);
  });

  it("lists Admins before CS Executives", async () => {
    const admin = await createAdmin(prisma);
    await createTeamUser(prisma, {
      actorId: admin.id,
      employeeId: "1517",
      name: "AAA Executive",
      designation: "Executive",
      role: "CS_EXECUTIVE",
      password: tempPassword,
      confirmPassword: tempPassword,
    });

    const listed = await listTeamMembers(prisma);
    expect(listed.map((member) => member.role)).toEqual([
      "ADMIN",
      "CS_EXECUTIVE",
    ]);
    expect(listed.map((member) => member.employeeId)).toEqual(["2061", "1517"]);
  });

  it("persists profile email and phone and lists people by search", async () => {
    const admin = await createAdmin(prisma);
    await createTeamUser(prisma, {
      actorId: admin.id,
      employeeId: "1513",
      name: "Searchable Person",
      designation: "Executive",
      role: "CS_EXECUTIVE",
      password: tempPassword,
      confirmPassword: tempPassword,
    });

    const updated = await updateTeamProfile(prisma, {
      actorId: admin.id,
      employeeId: "1513",
      firstName: "Searchable",
      lastName: "Person",
      designation: "Senior Executive",
      email: "searchable@pixofix.com",
      phone: "+880111",
      joiningDate: "2026-04-18",
      department: "Customer Operations",
      teamLabel: "Tier 1",
      managerName: "Sifat Sami",
      timeZone: "Asia/Dhaka",
      location: "Dhaka, Bangladesh",
    });
    expect(updated).toMatchObject({
      name: "Searchable Person",
      designation: "Senior Executive",
      email: "searchable@pixofix.com",
      phone: "+880111",
      department: "Customer Operations",
      teamLabel: "Tier 1",
      managerName: "Sifat Sami",
      timeZone: "Asia/Dhaka",
      location: "Dhaka, Bangladesh",
    });
    expect(updated.joiningDate?.toISOString().startsWith("2026-04-18")).toBe(
      true,
    );

    const listed = await listTeamMembers(prisma, { search: "1513" });
    expect(listed.map((member) => member.employeeId)).toEqual(["1513"]);
    await expect(getTeamProfileStats(prisma, updated.id)).resolves.toEqual({
      ticketsResolved: 0,
    });
    await expect(
      prisma.auditLog.findFirst({ where: { action: "TEAM_PROFILE_UPDATED" } }),
    ).resolves.toMatchObject({
      details: expect.objectContaining({
        fields: expect.arrayContaining([
          "email",
          "phone",
          "designation",
          "department",
          "teamLabel",
        ]),
      }),
    });
  });

  it("lists active session count and last active time", async () => {
    const admin = await createAdmin(prisma);
    const created = await createTeamUser(prisma, {
      actorId: admin.id,
      employeeId: "1516",
      name: "Session Person",
      designation: "Executive",
      role: "CS_EXECUTIVE",
      password: tempPassword,
      confirmPassword: tempPassword,
    });

    expect(created.activeSessionCount).toBe(0);
    expect(created.lastActiveAt).toBeNull();
    expect(created.passwordChangedAt).toBeInstanceOf(Date);

    const signedInAt = new Date();
    const session = await createAuthSession(prisma, created.id, signedInAt);
    const listed = await listTeamMembers(prisma, { search: "1516" });
    expect(listed[0]).toMatchObject({
      employeeId: "1516",
      activeSessionCount: 1,
      lastActiveAt: signedInAt,
    });

    await revokeAuthSession(prisma, session.id, new Date());
    const afterLogout = await listTeamMembers(prisma, { search: "1516" });
    expect(afterLogout[0]).toMatchObject({
      activeSessionCount: 0,
      lastActiveAt: signedInAt,
    });
  });

  it("disables login and refuses last-Admin disable or demote", async () => {
    const admin = await createAdmin(prisma);
    const executive = await createTeamUser(prisma, {
      actorId: admin.id,
      employeeId: "1514",
      name: "To Disable",
      designation: "Executive",
      role: "CS_EXECUTIVE",
      password: tempPassword,
      confirmPassword: tempPassword,
    });
    const executiveSession = await createAuthSession(prisma, executive.id);

    await setTeamAccountStatus(prisma, {
      actorId: admin.id,
      employeeId: "1514",
      nextStatus: "DISABLED",
    });
    await expect(
      prisma.userSession.findUnique({ where: { id: executiveSession.id } }),
    ).resolves.toMatchObject({ revokedAt: expect.any(Date) });
    await expect(
      authenticateCredentials(
        prisma,
        { employeeId: "1514", password: tempPassword },
        { rateLimitSecret },
      ),
    ).resolves.toEqual({
      ok: false,
      message: INVALID_CREDENTIALS_MESSAGE,
    });

    await expect(
      setTeamAccountStatus(prisma, {
        actorId: admin.id,
        employeeId: admin.employeeId,
        nextStatus: "DISABLED",
      }),
    ).rejects.toThrow(TEAM_ERRORS.SELF_TARGET);
    await expect(
      changeTeamRole(prisma, {
        actorId: admin.id,
        employeeId: admin.employeeId,
        nextRole: "CS_EXECUTIVE",
      }),
    ).rejects.toThrow(TEAM_ERRORS.SELF_TARGET);
    await expect(
      setTeamAccountStatus(prisma, {
        actorId: admin.id,
        employeeId: admin.employeeId,
        nextStatus: "DISABLED",
      }),
    ).rejects.toThrow(TEAM_ERRORS.SELF_TARGET);
    await expect(
      changeTeamRole(prisma, {
        actorId: "not-used",
        employeeId: admin.employeeId,
        nextRole: "CS_EXECUTIVE",
      }),
    ).rejects.toThrow();

    await expect(
      changeTeamRole(prisma, {
        actorId: executive.id,
        employeeId: admin.employeeId,
        nextRole: "CS_EXECUTIVE",
      }),
    ).rejects.toThrow(TEAM_ERRORS.LAST_ADMIN);
    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: admin.id } }),
    ).resolves.toMatchObject({ role: "ADMIN", accountStatus: "ACTIVE" });
  });

  it("resets a pending imported user so they can sign in", async () => {
    const admin = await createAdmin(prisma);
    const pending = await prisma.user.create({
      data: {
        employeeId: "1515",
        name: "Imported Executive",
        designation: "Executive",
        role: "CS_EXECUTIVE",
        accountStatus: "PENDING_ACTIVATION",
      },
    });

    await resetTeamPassword(prisma, {
      actorId: admin.id,
      employeeId: pending.employeeId,
      password: nextPassword,
      confirmPassword: nextPassword,
    });

    const refreshed = await prisma.user.findUniqueOrThrow({
      where: { id: pending.id },
      include: { credential: true },
    });
    expect(refreshed.accountStatus).toBe("ACTIVE");
    expect(refreshed.mustChangePassword).toBe(true);
    expect(refreshed.credential).not.toBeNull();
    await expect(
      authenticateCredentials(
        prisma,
        { employeeId: "1515", password: nextPassword },
        { rateLimitSecret },
      ),
    ).resolves.toMatchObject({
      employeeId: "1515",
      mustChangePassword: true,
    });
  });
});

async function createAdmin(prisma: PrismaClient) {
  const passwordHash = await argon2.hash(tempPassword, {
    type: argon2.argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 4,
  });
  return prisma.user.create({
    data: {
      employeeId: "2061",
      name: "Admin User",
      designation: "Administrator",
      role: "ADMIN",
      accountStatus: "ACTIVE",
      credential: { create: { passwordHash } },
    },
  });
}
