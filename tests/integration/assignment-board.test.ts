import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { assignRosterSlot, createShift, startCurrentWeek } from "../../lib/roster/server/roster-service";
import { listAssignmentBoard } from "../../lib/tickets/server/assignment-board";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

const password = "TempPassw0rd12";
const now = new Date("2026-08-18T04:00:00.000Z");

describe("assignment board shift columns", () => {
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

  it("shows rostered people on Current even when they are not Present", async () => {
    const seeded = await seedBoard(prisma);
    const board = await listAssignmentBoard(prisma, {
      shift: "current",
      now,
    });
    expect(board.columns.map((column) => column.userId)).toEqual([
      seeded.currentRostered.id,
    ]);
    expect(board.columns[0]?.status).toBe("OFFLINE");
  });

  it("shows every executive on All, including Offline roster leftovers", async () => {
    const seeded = await seedBoard(prisma);
    const board = await listAssignmentBoard(prisma, { shift: "all", now });
    expect(board.columns.map((column) => column.userId)).toEqual([
      seeded.currentRostered.id,
      seeded.nextRostered.id,
      seeded.previousRostered.id,
      seeded.busyPresent.id,
    ]);
    expect(
      board.columns.find((column) => column.userId === seeded.currentRostered.id)
        ?.shiftName,
    ).toBe("Morning");
    expect(
      board.columns.find((column) => column.userId === seeded.nextRostered.id)
        ?.shiftName,
    ).toBe("Evening");
    expect(
      board.columns.find((column) => column.userId === seeded.previousRostered.id)
        ?.shiftName,
    ).toBe("Night");
    expect(
      board.columns.find((column) => column.userId === seeded.busyPresent.id)
        ?.shiftName,
    ).toBeNull();
  });

  it("pins Next and Previous to the adjacent published roster slots", async () => {
    const seeded = await seedBoard(prisma);
    const nextBoard = await listAssignmentBoard(prisma, {
      shift: "next",
      now,
    });
    const previousBoard = await listAssignmentBoard(prisma, {
      shift: "previous",
      now,
    });
    expect(nextBoard.columns.map((column) => column.userId)).toEqual([
      seeded.nextRostered.id,
    ]);
    expect(previousBoard.columns.map((column) => column.userId)).toEqual([
      seeded.previousRostered.id,
    ]);
  });

  it("includes extra published shifts on Next during Morning, not only Evening", async () => {
    const morningNow = new Date("2026-08-18T04:00:00.000Z");
    const seeded = await seedOverlappingBoard(prisma, morningNow);
    const board = await listAssignmentBoard(prisma, {
      shift: "next",
      now: morningNow,
    });
    expect(board.columns.map((column) => column.userId).sort()).toEqual(
      [seeded.earlyEvening.id, seeded.evening.id].sort(),
    );
    expect(
      board.columns.find((column) => column.userId === seeded.earlyEvening.id)
        ?.shiftName,
    ).toBe("Early Evening");
    expect(
      board.columns.find((column) => column.userId === seeded.evening.id)
        ?.shiftName,
    ).toBe("Evening");
  });

  it("tags every published roster shift on All, including extras that are not Current", async () => {
    const morningNow = new Date("2026-08-18T04:00:00.000Z");
    const seeded = await seedOverlappingBoard(prisma, morningNow);
    const board = await listAssignmentBoard(prisma, {
      shift: "all",
      now: morningNow,
    });
    expect(board.columns.map((column) => column.userId)).toEqual([
      seeded.morningOnly.id,
      seeded.earlyEvening.id,
      seeded.evening.id,
      seeded.lateEvening.id,
    ]);
    expect(board.columns.map((column) => column.shiftName)).toEqual([
      "Morning",
      "Early Evening",
      "Evening",
      "Late Evening",
    ]);
  });

  it("includes every overlapping Now shift on Current, not only the first", async () => {
    const overlapNow = new Date("2026-08-18T12:00:00.000Z");
    const seeded = await seedOverlappingBoard(prisma, overlapNow);
    const board = await listAssignmentBoard(prisma, {
      shift: "current",
      now: overlapNow,
    });
    expect(board.columns.map((column) => column.userId)).toEqual([
      seeded.earlyEvening.id,
      seeded.evening.id,
      seeded.lateEvening.id,
    ]);
    expect(
      board.columns.map((column) => column.userId).includes(seeded.morningOnly.id),
    ).toBe(false);
    expect(
      board.columns.map((column) => ({
        userId: column.userId,
        shiftName: column.shiftName,
      })),
    ).toEqual(
      expect.arrayContaining([
        { userId: seeded.earlyEvening.id, shiftName: "Early Evening" },
        { userId: seeded.evening.id, shiftName: "Evening" },
        { userId: seeded.lateEvening.id, shiftName: "Late Evening" },
      ]),
    );
  });

  it("shows the registered client name on assignment cards", async () => {
    await prisma.user.create({
      data: {
        employeeId: "2063",
        name: "Admin User",
        designation: "Administrator",
        role: "ADMIN",
        accountStatus: "ACTIVE",
      },
    });
    const mailbox = await prisma.emailMailbox.create({
      data: {
        address: "support@pixofix.test",
        googleUserId: "google-support-assignment",
      },
    });
    await prisma.client.create({
      data: {
        internalName: "YETI",
        contacts: {
          create: { email: "yeti@example.com", kind: "POC" },
        },
      },
    });
    const linked = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "th-yeti",
      gmailMessageId: "m-yeti",
      fromAddress: "yeti@example.com",
      customerEmail: "yeti@example.com",
      customerName: "Yeti Buyer",
      toAddresses: ["support@pixofix.test"],
      subject: "Cooler logos",
      textBody: "Please update the logos.",
      sentAt: now,
    });
    const unmatched = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "th-unknown",
      gmailMessageId: "m-unknown",
      fromAddress: "unknown@example.com",
      customerEmail: "unknown@example.com",
      customerName: "Unknown Sender",
      toAddresses: ["support@pixofix.test"],
      subject: "Who is this",
      textBody: "No account on file.",
      sentAt: now,
    });

    const board = await listAssignmentBoard(prisma, { shift: "all", now });
    const byId = new Map(board.queue.map((card) => [card.id, card]));
    expect(byId.get(linked.ticket.id)?.clientName).toBe("YETI");
    expect(byId.get(unmatched.ticket.id)?.clientName).toBeNull();
  });
});

async function seedBoard(prisma: PrismaClient) {
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 4,
  });
  const admin = await prisma.user.create({
    data: {
      employeeId: "2061",
      name: "Admin User",
      designation: "Administrator",
      role: "ADMIN",
      accountStatus: "ACTIVE",
      credential: { create: { passwordHash } },
    },
  });
  const currentRostered = await createExecutive(prisma, passwordHash, {
    employeeId: "1510",
    name: "Current Roster",
  });
  const nextRostered = await createExecutive(prisma, passwordHash, {
    employeeId: "1511",
    name: "Next Roster",
  });
  const previousRostered = await createExecutive(prisma, passwordHash, {
    employeeId: "1512",
    name: "Previous Roster",
  });
  const busyPresent = await createExecutive(prisma, passwordHash, {
    employeeId: "1513",
    name: "Busy Present",
  });
  const week = await startCurrentWeek(prisma, { actorId: admin.id, now });
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: currentRostered.id,
    shiftId: "shift-morning",
    workDate: "2026-08-18",
    now,
  });
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: nextRostered.id,
    shiftId: "shift-evening",
    workDate: "2026-08-18",
    now,
  });
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: previousRostered.id,
    shiftId: "shift-night",
    workDate: "2026-08-17",
    now,
  });
  await prisma.attendanceDay.create({
    data: {
      userId: busyPresent.id,
      workDate: new Date("2026-08-18T00:00:00.000Z"),
      status: "PRESENT",
      source: "AUTO",
      clockInAt: now,
    },
  });
  await prisma.availabilityInterval.create({
    data: {
      userId: busyPresent.id,
      workDate: new Date("2026-08-18T00:00:00.000Z"),
      status: "BUSY",
      startedAt: now,
    },
  });
  return { currentRostered, nextRostered, previousRostered, busyPresent };
}

async function seedOverlappingBoard(prisma: PrismaClient, overlapNow: Date) {
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 4,
  });
  const admin = await prisma.user.create({
    data: {
      employeeId: "2062",
      name: "Admin User",
      designation: "Administrator",
      role: "ADMIN",
      accountStatus: "ACTIVE",
      credential: { create: { passwordHash } },
    },
  });
  const morningOnly = await createExecutive(prisma, passwordHash, {
    employeeId: "1520",
    name: "Morning Only",
  });
  const earlyEvening = await createExecutive(prisma, passwordHash, {
    employeeId: "1521",
    name: "Early Evening",
  });
  const evening = await createExecutive(prisma, passwordHash, {
    employeeId: "1522",
    name: "Evening Shift",
  });
  const lateEvening = await createExecutive(prisma, passwordHash, {
    employeeId: "1523",
    name: "Late Evening",
  });
  const week = await startCurrentWeek(prisma, {
    actorId: admin.id,
    now: overlapNow,
  });
  const early = await createShift(prisma, {
    actorId: admin.id,
    name: "Early Evening",
    startTime: "13:00",
    endTime: "21:00",
  });
  const late = await createShift(prisma, {
    actorId: admin.id,
    name: "Late Evening",
    startTime: "17:00",
    endTime: "01:00",
  });
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: morningOnly.id,
    shiftId: "shift-morning",
    workDate: "2026-08-18",
    now: overlapNow,
  });
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: earlyEvening.id,
    shiftId: early.id,
    workDate: "2026-08-18",
    now: overlapNow,
  });
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: evening.id,
    shiftId: "shift-evening",
    workDate: "2026-08-18",
    now: overlapNow,
  });
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: lateEvening.id,
    shiftId: late.id,
    workDate: "2026-08-18",
    now: overlapNow,
  });
  return { morningOnly, earlyEvening, evening, lateEvening };
}

async function createExecutive(
  prisma: PrismaClient,
  passwordHash: string,
  input: { employeeId: string; name: string },
) {
  return prisma.user.create({
    data: {
      employeeId: input.employeeId,
      name: input.name,
      designation: "Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
      credential: { create: { passwordHash } },
    },
  });
}
