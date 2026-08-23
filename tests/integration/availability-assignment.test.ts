import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { ATTENDANCE_ERRORS } from "../../lib/attendance/domain/errors";
import { clockIn, getAttendanceBoard, signOff } from "../../lib/attendance/server/attendance-service";
import { setAvailability } from "../../lib/availability/server/availability-service";
import { assignRosterSlot as assignRosterSlotAt, startCurrentWeek } from "../../lib/roster/server/roster-service";
import { ASSIGNMENT_ERRORS } from "../../lib/tickets/domain/assignment";
import {
  assignTicket,
  ingestInboundEmail,
} from "../../lib/tickets/server/ticket-service";

const tempPassword = "TempPassw0rd12";
const onTime = new Date("2026-08-17T01:05:00.000Z");
const midShift = new Date("2026-08-17T04:00:00.000Z");
const signOffAt = new Date("2026-08-17T09:00:00.000Z");

function assignRosterSlot(
  db: Parameters<typeof assignRosterSlotAt>[0],
  input: Omit<Parameters<typeof assignRosterSlotAt>[1], "now">,
) {
  return assignRosterSlotAt(db, { ...input, now: onTime });
}

describe("availability auto-assign and manual queue assign", () => {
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

  it("clocks in as Online and drains the queue", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    const mailbox = await createMailbox(prisma);
    const waiting = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-wait", "m-wait"),
    );
    expect(waiting.ticket.status).toBe("NEW");
    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: waiting.ticket.id },
      }),
    ).resolves.toBeNull();

    await clockIn(prisma, { actorId: executive.id, now: onTime });
    const assignment = await prisma.ticketAssignment.findUnique({
      where: { ticketId: waiting.ticket.id },
    });
    expect(assignment).toMatchObject({
      assigneeId: executive.id,
      source: "AUTO",
    });
    const open = await prisma.availabilityInterval.findFirst({
      where: { userId: executive.id, endedAt: null },
    });
    expect(open?.status).toBe("ONLINE");
  });

  it("does not auto-assign while Busy, and keeps tickets queued until someone is Online", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    await setAvailability(prisma, {
      actorId: executive.id,
      status: "BUSY",
      now: midShift,
    });
    const mailbox = await createMailbox(prisma);
    const queued = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-busy", "m-busy"),
    );
    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: queued.ticket.id },
      }),
    ).resolves.toBeNull();
  });

  it("allows Admin to assign a queued ticket to On Break and rejects Online", async () => {
    const { admin, executive } = await seedRosteredMorning(prisma);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    await setAvailability(prisma, {
      actorId: executive.id,
      status: "ON_BREAK",
      now: midShift,
    });
    const mailbox = await createMailbox(prisma);
    const queued = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-break", "m-break"),
    );
    const assigned = await assignTicket(prisma, {
      ticketId: queued.ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    expect(assigned.assignment).toMatchObject({
      assigneeId: executive.id,
      source: "ADMIN",
    });

    const leftover = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-left", "m-left"),
    );
    await prisma.availabilityInterval.updateMany({
      where: { userId: executive.id, endedAt: null },
      data: { endedAt: new Date("2026-08-17T05:00:00.000Z") },
    });
    await prisma.availabilityInterval.create({
      data: {
        userId: executive.id,
        workDate: new Date("2026-08-17T00:00:00.000Z"),
        status: "ONLINE",
        startedAt: new Date("2026-08-17T05:00:00.000Z"),
      },
    });
    await expect(
      assignTicket(prisma, {
        ticketId: leftover.ticket.id,
        assigneeId: executive.id,
        actor: admin,
      }),
    ).rejects.toThrow(ASSIGNMENT_ERRORS.ONLINE);
  });

  it("requires closed work before Sign off, then stops auto-assign", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    const mailbox = await createMailbox(prisma);
    const first = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-keep", "m-keep"),
    );
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: first.ticket.id },
      }),
    ).resolves.toMatchObject({ assigneeId: executive.id });

    await setAvailability(prisma, {
      actorId: executive.id,
      status: "ON_BREAK",
      now: new Date("2026-08-17T03:00:00.000Z"),
    });
    await setAvailability(prisma, {
      actorId: executive.id,
      status: "ONLINE",
      now: new Date("2026-08-17T03:30:00.000Z"),
    });
    await expect(
      signOff(prisma, { actorId: executive.id, now: signOffAt }),
    ).rejects.toThrow(ATTENDANCE_ERRORS.OPEN_WORK);
    await prisma.ticket.update({
      where: { id: first.ticket.id },
      data: { status: "CLOSED" },
    });
    await signOff(prisma, { actorId: executive.id, now: signOffAt });
    await expect(
      prisma.availabilityInterval.findFirst({
        where: { userId: executive.id, endedAt: null },
      }),
    ).resolves.toBeNull();

    const later = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-after", "m-after"),
    );
    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: later.ticket.id },
      }),
    ).resolves.toBeNull();
    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: first.ticket.id },
      }),
    ).resolves.toMatchObject({ assigneeId: executive.id });

    const board = await getAttendanceBoard(prisma, {
      workDate: "2026-08-17",
      now: signOffAt,
    });
    const row = board.rows.find((item) => item.userId === executive.id);
    expect(row).toMatchObject({
      working: "7h 25m",
      breakTime: "30m",
      busyTime: null,
    });
  });
});

async function seedRosteredMorning(prisma: PrismaClient) {
  const passwordHash = await argon2.hash(tempPassword, {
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
  const executive = await prisma.user.create({
    data: {
      employeeId: "1510",
      name: "CS Executive",
      designation: "Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
      credential: { create: { passwordHash } },
    },
  });
  const week = await startCurrentWeek(prisma, {
    actorId: admin.id,
    now: onTime,
  });
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: executive.id,
    shiftId: "shift-morning",
    workDate: "2026-08-17",
  });
  return { admin, executive };
}

async function createMailbox(prisma: PrismaClient) {
  return prisma.emailMailbox.create({
    data: {
      address: "support@pixofix.test",
      googleUserId: "google-support",
    },
  });
}

function inbound(mailboxId: string, threadId: string, messageId: string) {
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    subject: "Printer issue",
    customerEmail: "customer@example.com",
    fromAddress: "customer@example.com",
    toAddresses: ["support@pixofix.test"],
    textBody: "The printer is offline.",
    sentAt: new Date("2026-08-16T00:00:00.000Z"),
    priority: "HIGH" as const,
  };
}
