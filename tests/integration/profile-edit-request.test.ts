import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import {
  latestOwnProfileEditStatus,
  listPendingProfileEditRequests,
  requestOwnProfileEdit,
  reviewProfileEditRequest,
  updateOwnProfile,
} from "../../lib/team/server/profile-edit-request-service";

const tempPassword = "TempPassw0rd12";

describe("executive profile-edit requests", () => {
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

  it("notifies active Admins and reuses a pending request", async () => {
    const admin = await createAdmin(prisma, "2061");
    await createAdmin(prisma, "2062", "DISABLED");
    const executive = await createExecutive(prisma);

    const first = await requestOwnProfileEdit(prisma, executive.id);
    const second = await requestOwnProfileEdit(prisma, executive.id);

    expect(second.id).toBe(first.id);
    expect(first.status).toBe("PENDING");
    await expect(latestOwnProfileEditStatus(prisma, executive.id)).resolves.toBe(
      "PENDING",
    );
    await expect(listPendingProfileEditRequests(prisma)).resolves.toEqual([
      expect.objectContaining({
        id: first.id,
        userId: executive.id,
        userName: "CS Executive",
        employeeId: "1510",
        status: "PENDING",
      }),
    ]);

    const notifications = await prisma.notification.findMany({
      orderBy: { createdAt: "asc" },
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      userId: admin.id,
      type: "PROFILE_EDIT_REQUEST",
      title: "Profile edit request",
      body: "CS Executive (1510) requested permission to edit their profile.",
      dedupeKey: `profile-edit-request:${first.id}:${admin.id}`,
    });
  });

  it("refuses save until an Admin approves, then consumes the approval", async () => {
    const admin = await createAdmin(prisma, "2061");
    const executive = await createExecutive(prisma);

    await expect(
      updateOwnProfile(prisma, {
        userId: executive.id,
        firstName: "Ada",
        lastName: "Lovelace",
      }),
    ).rejects.toThrow(
      "An Admin must approve your profile edit request before you can save changes.",
    );

    const pending = await requestOwnProfileEdit(prisma, executive.id);
    await reviewProfileEditRequest(prisma, {
      actorId: admin.id,
      requestId: pending.id,
      decision: "REJECTED",
    });
    await expect(
      updateOwnProfile(prisma, {
        userId: executive.id,
        firstName: "Ada",
        lastName: "Lovelace",
      }),
    ).rejects.toThrow(
      "An Admin must approve your profile edit request before you can save changes.",
    );

    const next = await requestOwnProfileEdit(prisma, executive.id);
    expect(next.id).not.toBe(pending.id);
    await reviewProfileEditRequest(prisma, {
      actorId: admin.id,
      requestId: next.id,
      decision: "APPROVED",
    });
    await expect(listPendingProfileEditRequests(prisma)).resolves.toEqual([]);
    await expect(latestOwnProfileEditStatus(prisma, executive.id)).resolves.toBe(
      "APPROVED",
    );

    const saved = await updateOwnProfile(prisma, {
      userId: executive.id,
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada.lovelace@pixofix.test",
      phone: "01711000111",
      location: "Dhaka",
      gender: "FEMALE",
    });
    expect(saved).toMatchObject({
      id: executive.id,
      name: "Ada Lovelace",
      email: "ada.lovelace@pixofix.test",
      phone: "01711000111",
      location: "Dhaka",
      gender: "FEMALE",
    });
    await expect(
      prisma.profileEditRequest.findUniqueOrThrow({ where: { id: next.id } }),
    ).resolves.toMatchObject({ status: "REJECTED", reviewerId: admin.id });
    await expect(
      prisma.auditLog.findFirst({ where: { action: "OWN_PROFILE_UPDATED" } }),
    ).resolves.toMatchObject({
      actorId: executive.id,
      targetId: executive.id,
    });

    await expect(
      updateOwnProfile(prisma, {
        userId: executive.id,
        firstName: "Ada",
        lastName: "Byron",
      }),
    ).rejects.toThrow(
      "An Admin must approve your profile edit request before you can save changes.",
    );
  });

  it("does not review a request that is no longer pending", async () => {
    const admin = await createAdmin(prisma, "2061");
    const executive = await createExecutive(prisma);
    const pending = await requestOwnProfileEdit(prisma, executive.id);
    await reviewProfileEditRequest(prisma, {
      actorId: admin.id,
      requestId: pending.id,
      decision: "APPROVED",
    });

    await expect(
      reviewProfileEditRequest(prisma, {
        actorId: admin.id,
        requestId: pending.id,
        decision: "REJECTED",
      }),
    ).rejects.toThrow("This profile edit request is no longer pending.");
  });
});

async function createAdmin(
  prisma: PrismaClient,
  employeeId: string,
  accountStatus: "ACTIVE" | "DISABLED" = "ACTIVE",
) {
  const passwordHash = await argon2.hash(tempPassword, {
    type: argon2.argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 4,
  });
  return prisma.user.create({
    data: {
      employeeId,
      name: `Admin ${employeeId}`,
      designation: "Administrator",
      role: "ADMIN",
      accountStatus,
      credential: { create: { passwordHash } },
    },
  });
}

async function createExecutive(prisma: PrismaClient) {
  const passwordHash = await argon2.hash(tempPassword, {
    type: argon2.argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 4,
  });
  return prisma.user.create({
    data: {
      employeeId: "1510",
      name: "CS Executive",
      designation: "Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
      credential: { create: { passwordHash } },
    },
  });
}
