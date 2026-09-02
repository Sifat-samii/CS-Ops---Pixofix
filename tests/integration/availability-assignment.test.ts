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
  takeTicket,
} from "../../lib/tickets/server/ticket-service";
import { drainQueue } from "../../lib/tickets/server/assignment-service";

const tempPassword = "TempPassw0rd12";
const onTime = new Date("2026-08-17T01:05:00.000Z");
const midShift = new Date("2026-08-17T04:00:00.000Z");
const afterMorning = new Date("2026-08-17T09:30:00.000Z");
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

  it("auto-assigns client-support tickets and leaves older portal tickets queued", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    const clientMailbox = await createMailbox(prisma);
    const portalMailbox = await createMailbox(prisma, "orderdata@pixofix.test");
    const portal = await ingestInboundEmail(prisma, {
      ...inbound(portalMailbox.id, "th-portal", "m-portal"),
      toAddresses: ["orderdata@pixofix.test"],
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
    });
    const client = await ingestInboundEmail(
      prisma,
      inbound(clientMailbox.id, "th-client", "m-client"),
    );
    expect(portal.ticket.workstream).toBe("ORDER_DESK");
    expect(client.ticket.workstream).toBe("CLIENT_SUPPORT");

    await clockIn(prisma, { actorId: executive.id, now: onTime });

    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: client.ticket.id },
      }),
    ).resolves.toMatchObject({
      assigneeId: executive.id,
      source: "AUTO",
    });
    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: portal.ticket.id },
      }),
    ).resolves.toBeNull();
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

  it("does not auto-assign an Online leftover who is Idle after their shift ends", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    const mailbox = await createMailbox(prisma);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    const queued = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-idle", "m-idle"),
    );

    await drainQueue(prisma, { now: afterMorning });

    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: queued.ticket.id },
      }),
    ).resolves.toBeNull();
    await expect(
      prisma.availabilityInterval.findFirst({
        where: { userId: executive.id, endedAt: null },
      }),
    ).resolves.toMatchObject({ status: "ONLINE" });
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

  it("allows Admin to assign a queued ticket to On Break or Online", async () => {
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
    const onlineAssigned = await assignTicket(prisma, {
      ticketId: leftover.ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    expect(onlineAssigned.assignment).toMatchObject({
      assigneeId: executive.id,
      source: "ADMIN",
    });
  });

  it("rejects Admin assign to an Absent executive", async () => {
    const { admin, executive } = await seedRosteredMorning(prisma);
    const mailbox = await createMailbox(prisma);
    const queued = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-absent", "m-absent"),
    );
    await expect(
      assignTicket(prisma, {
        ticketId: queued.ticket.id,
        assigneeId: executive.id,
        actor: admin,
      }),
    ).rejects.toThrow(ASSIGNMENT_ERRORS.NOT_ASSIGNABLE);
  });

  it("stops auto-assign at 10 tickets but still allows Admin assign and Claim", async () => {
    const { admin, executive } = await seedRosteredMorning(prisma);
    const mailbox = await createMailbox(prisma);
    for (let index = 0; index < 10; index += 1) {
      await ingestInboundEmail(
        prisma,
        inbound(mailbox.id, `th-cap-${index}`, `m-cap-${index}`),
      );
    }
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    expect(
      await prisma.ticketAssignment.count({ where: { assigneeId: executive.id } }),
    ).toBe(10);

    const eleventh = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-cap-10", "m-cap-10"),
    );
    await drainQueue(prisma);
    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: eleventh.ticket.id },
      }),
    ).resolves.toBeNull();

    const adminAssigned = await assignTicket(prisma, {
      ticketId: eleventh.ticket.id,
      assigneeId: executive.id,
      actor: admin,
    });
    expect(adminAssigned.assignment).toMatchObject({
      assigneeId: executive.id,
      source: "ADMIN",
    });

    const twelfth = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "th-cap-11", "m-cap-11"),
    );
    await drainQueue(prisma);
    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: twelfth.ticket.id },
      }),
    ).resolves.toBeNull();

    const claimed = await takeTicket(prisma, {
      ticketId: twelfth.ticket.id,
      actor: { id: executive.id, role: "CS_EXECUTIVE" },
    });
    expect(claimed.assignment).toMatchObject({
      assigneeId: executive.id,
      source: "SELF",
    });
  });

  it("auto-assigns the highest-priority queued ticket first", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    const mailbox = await createMailbox(prisma);
    for (let index = 0; index < 9; index += 1) {
      await ingestInboundEmail(
        prisma,
        inbound(mailbox.id, `th-pri-${index}`, `m-pri-${index}`),
      );
    }
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    await setAvailability(prisma, {
      actorId: executive.id,
      status: "BUSY",
      now: midShift,
    });
    const olderLow = await ingestInboundEmail(prisma, {
      ...inbound(mailbox.id, "th-pri-low", "m-pri-low"),
      priority: "LOW",
      sentAt: new Date("2026-08-16T00:00:00.000Z"),
    });
    const newerCritical = await ingestInboundEmail(prisma, {
      ...inbound(mailbox.id, "th-pri-crit", "m-pri-crit"),
      priority: "CRITICAL",
      sentAt: new Date("2026-08-16T02:00:00.000Z"),
    });
    await setAvailability(prisma, {
      actorId: executive.id,
      status: "ONLINE",
      now: new Date("2026-08-17T05:00:00.000Z"),
    });

    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: newerCritical.ticket.id },
      }),
    ).resolves.toMatchObject({
      assigneeId: executive.id,
      source: "AUTO",
    });
    await expect(
      prisma.ticketAssignment.findUnique({
        where: { ticketId: olderLow.ticket.id },
      }),
    ).resolves.toBeNull();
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

async function createMailbox(
  prisma: PrismaClient,
  address = "support@pixofix.test",
) {
  return prisma.emailMailbox.create({
    data: {
      address,
      googleUserId: `google-${address}`,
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
