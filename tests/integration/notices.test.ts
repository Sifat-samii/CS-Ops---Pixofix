import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { AuthorizationError } from "../../lib/auth/guards";
import {
  createNotice,
  deleteNotice,
  listActiveNotices,
  listNotices,
  updateNotice,
} from "../../lib/notices/server/notice-service";

describe("notices", () => {
  let bridge: PGliteBridge;
  let prisma: PrismaClient;

  beforeAll(async () => {
    bridge = new PGliteBridge();
    await pushMigrations(bridge.pglite, { migrationsPath: "prisma/migrations" });
    prisma = new PrismaClient({ adapter: bridge.adapter });
  });

  beforeEach(async () => bridge.resetDb());

  afterAll(async () => {
    await prisma.$disconnect();
    await bridge.close();
  });

  it("lets both roles read active notices, with pinned notices first", async () => {
    const admin = await createUser(prisma, "ADMIN", "7201");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "7202");
    const now = new Date("2026-08-24T06:00:00.000Z");
    await createNotice(prisma, {
      actor: admin,
      title: "Routine update",
      body: "Use the new ticket labels.",
    });
    await createNotice(prisma, {
      actor: admin,
      title: "Pinned shift alert",
      body: "Coverage starts at 15:00.",
      pinned: true,
    });
    await createNotice(prisma, {
      actor: admin,
      title: "Expired notice",
      body: "No longer active.",
      expiresAt: new Date("2026-08-24T05:59:00.000Z"),
    });

    const notices = await listActiveNotices(prisma, { actor: executive, now });

    expect(notices.map((notice) => notice.title)).toEqual([
      "Pinned shift alert",
      "Routine update",
    ]);
  });

  it("enforces Admin-only create, update, management list, and delete", async () => {
    const admin = await createUser(prisma, "ADMIN", "7201");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "7202");
    const notice = await createNotice(prisma, {
      actor: admin,
      title: "Initial title",
      body: "Initial body",
    });

    await expect(
      createNotice(prisma, { actor: executive, title: "No", body: "Denied" }),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(listNotices(prisma, { actor: executive })).rejects.toBeInstanceOf(
      AuthorizationError,
    );
    await expect(
      updateNotice(prisma, {
        actor: executive,
        noticeId: notice.id,
        title: "No",
        body: "Denied",
        pinned: false,
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const updated = await updateNotice(prisma, {
      actor: admin,
      noticeId: notice.id,
      title: "Updated title",
      body: "Updated body",
      pinned: true,
    });
    expect(updated).toMatchObject({ title: "Updated title", pinned: true });

    await deleteNotice(prisma, { actor: admin, noticeId: notice.id });
    await expect(prisma.notice.count()).resolves.toBe(0);
  });
});

function createUser(
  prisma: PrismaClient,
  role: "ADMIN" | "CS_EXECUTIVE",
  employeeId: string,
) {
  return prisma.user.create({
    data: {
      employeeId,
      name: `Notice user ${employeeId}`,
      designation: role === "ADMIN" ? "Administrator" : "CS Executive",
      role,
      accountStatus: "ACTIVE",
    },
  });
}
