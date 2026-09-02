import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { ATTENDANCE_ERRORS } from "../../lib/attendance/domain/errors";
import {
  clockIn,
  getClockMenuState,
  signOff,
} from "../../lib/attendance/server/attendance-service";
import {
  reconcileShiftBoundaries,
  startOvertime,
} from "../../lib/attendance/server/shift-boundary-service";
import { createAuthSession } from "../../lib/auth/sessions";
import { listPresenceStatuses } from "../../lib/presence/server/presence-service";
import { assignOvertime } from "../../lib/overtime/server/overtime-service";
import {
  assignRosterSlot as assignRosterSlotAt,
  startCurrentWeek,
} from "../../lib/roster/server/roster-service";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

const tempPassword = "TempPassw0rd12";
const onTime = new Date("2026-08-17T01:05:00.000Z");
const shiftEnd = new Date("2026-08-17T09:00:00.000Z");
const justAfterShift = new Date("2026-08-17T09:05:00.000Z");
const autoDue = new Date("2026-08-17T09:30:00.000Z");

function assignRosterSlot(
  db: Parameters<typeof assignRosterSlotAt>[0],
  input: Omit<Parameters<typeof assignRosterSlotAt>[1], "now">,
) {
  return assignRosterSlotAt(db, { ...input, now: onTime });
}

describe("shift-boundary attendance", () => {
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

  it("offers Sign off and Start Overtime after the shift, and keeps them Idle until overtime starts", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    await createAuthSession(prisma, executive.id, justAfterShift);

    await expect(
      getClockMenuState(prisma, { userId: executive.id, now: justAfterShift }),
    ).resolves.toMatchObject({ action: "shiftEnd" });
    expect(await listPresenceStatuses(prisma, justAfterShift)).toEqual({
      [executive.id]: "IDLE",
    });

    await startOvertime(prisma, { actorId: executive.id, now: justAfterShift });
    expect(await listPresenceStatuses(prisma, justAfterShift)).toEqual({
      [executive.id]: "ONLINE",
    });
    await expect(
      getClockMenuState(prisma, { userId: executive.id, now: justAfterShift }),
    ).resolves.toMatchObject({
      action: "signOff",
      overtimeNotice: "started",
    });
  });

  it("rejects Start Overtime during the shift", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    await expect(
      startOvertime(prisma, { actorId: executive.id, now: onTime }),
    ).rejects.toThrow(ATTENDANCE_ERRORS.START_OVERTIME_IN_SHIFT);
  });

  it("auto-starts assigned overtime at shift end and auto-signs off 30 minutes after it elapses", async () => {
    const { admin, executive } = await seedRosteredMorning(prisma);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    await createAuthSession(prisma, executive.id, shiftEnd);
    await assignOvertime(prisma, {
      actorId: admin.id,
      userId: executive.id,
      workDate: "2026-08-17",
      shiftId: "shift-morning",
      extraHours: 0.5,
      now: onTime,
    });

    await reconcileShiftBoundaries(prisma, shiftEnd);
    const started = await prisma.overtimeEntry.findFirstOrThrow({
      where: { userId: executive.id, source: "ASSIGNED" },
    });
    expect(started.startedAt?.toISOString()).toBe(shiftEnd.toISOString());
    expect(await listPresenceStatuses(prisma, shiftEnd)).toEqual({
      [executive.id]: "ONLINE",
    });

    const overtimeEnd = new Date("2026-08-17T09:30:00.000Z");
    await createAuthSession(prisma, executive.id, overtimeEnd);
    await reconcileShiftBoundaries(prisma, overtimeEnd);
    expect(await listPresenceStatuses(prisma, overtimeEnd)).toEqual({
      [executive.id]: "IDLE",
    });

    const afterGrace = new Date("2026-08-17T10:00:00.000Z");
    await reconcileShiftBoundaries(prisma, afterGrace);
    const day = await prisma.attendanceDay.findFirstOrThrow({
      where: { userId: executive.id },
    });
    expect(day.signOffAt?.toISOString()).toBe(afterGrace.toISOString());
    expect(await prisma.userSession.count({ where: { revokedAt: null } })).toBe(
      0,
    );
  });

  it("closes leftover clock-in with no roster slot immediately", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    await prisma.rosterSlot.deleteMany({ where: { userId: executive.id } });
    await prisma.attendanceDay.create({
      data: {
        userId: executive.id,
        workDate: new Date("2026-08-16T00:00:00.000Z"),
        status: "PRESENT",
        source: "AUTO",
        clockInAt: onTime,
      },
    });

    await reconcileShiftBoundaries(prisma, onTime);
    const day = await prisma.attendanceDay.findFirstOrThrow({
      where: { userId: executive.id },
    });
    expect(day.signOffAt?.toISOString()).toBe(onTime.toISOString());
  });

  it("dumps leftover tickets to the queue on auto sign-off", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    await createAuthSession(prisma, executive.id, onTime);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    const ticket = await createAssignedTicket(prisma, executive.id);

    await expect(
      signOff(prisma, { actorId: executive.id, now: justAfterShift }),
    ).rejects.toThrow(ATTENDANCE_ERRORS.OPEN_WORK);

    await reconcileShiftBoundaries(prisma, autoDue);
    expect(
      await prisma.ticketAssignment.findUnique({ where: { ticketId: ticket.id } }),
    ).toBeNull();
    const release = await prisma.ticketRelease.findFirstOrThrow({
      where: { ticketId: ticket.id },
    });
    expect(release.cause).toBe("AUTO_SIGN_OFF");
  });
});

async function createAssignedTicket(prisma: PrismaClient, assigneeId: string) {
  const mailbox = await prisma.emailMailbox.create({
    data: {
      address: "support@pixofix.test",
      googleUserId: "google-support",
    },
  });
  const { ticket } = await ingestInboundEmail(prisma, {
    mailboxId: mailbox.id,
    gmailThreadId: "shift-boundary-open-work",
    gmailMessageId: "shift-boundary-open-work-message",
    fromAddress: "client@example.com",
    customerEmail: "client@example.com",
    customerName: "Jordan Blake",
    toAddresses: ["support@pixofix.test"],
    subject: "Open revision",
    textBody: "Please revise the crop.",
    sentAt: onTime,
  });
  await prisma.ticketAssignment.create({
    data: { ticketId: ticket.id, assigneeId, source: "SELF" },
  });
  return ticket;
}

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
  const week = await startCurrentWeek(prisma, { actorId: admin.id, now: onTime });
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: executive.id,
    shiftId: "shift-morning",
    workDate: "2026-08-17",
  });
  return { admin, executive };
}
