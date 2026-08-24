import argon2 from "argon2";
import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { ATTENDANCE_ERRORS } from "../../lib/attendance/domain/errors";
import {
  clockIn,
  getAttendanceBoard,
  getClockMenuState,
  getMonthlyAttendanceRecord,
  signOff,
  snapshotFirstAttendanceLogin,
} from "../../lib/attendance/server/attendance-service";
import {
  assignRosterSlot as assignRosterSlotAt,
  setWeeklyHolidayEnabled,
  startCurrentWeek,
} from "../../lib/roster/server/roster-service";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

const tempPassword = "TempPassw0rd12";
const onTime = new Date("2026-08-17T01:05:00.000Z");
const late = new Date("2026-08-17T01:22:00.000Z");
const leftEarly = new Date("2026-08-17T08:30:00.000Z");

function assignRosterSlot(
  db: Parameters<typeof assignRosterSlotAt>[0],
  input: Omit<Parameters<typeof assignRosterSlotAt>[1], "now">,
) {
  return assignRosterSlotAt(db, { ...input, now: onTime });
}

describe("attendance clock-in and sign-off", () => {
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

  it("clocks in on time without a Late tag, then records working time on sign-off", async () => {
    const { admin, executive } = await seedRosteredMorning(prisma);

    await expect(
      clockIn(prisma, { actorId: admin.id, now: onTime }),
    ).rejects.toThrow(ATTENDANCE_ERRORS.NOT_EXECUTIVE);

    const present = await clockIn(prisma, { actorId: executive.id, now: onTime });
    expect(present).toMatchObject({
      status: "PRESENT",
      clockInAt: onTime,
    });

    await expect(
      clockIn(prisma, { actorId: executive.id, now: late }),
    ).rejects.toThrow(ATTENDANCE_ERRORS.ALREADY_CLOCKED_IN);

    const board = await getAttendanceBoard(prisma, {
      workDate: "2026-08-17",
      now: onTime,
    });
    const row = board.rows.find((item) => item.userId === executive.id);
    expect(row).toMatchObject({
      status: "PRESENT",
      lateAt: null,
      working: null,
      tags: [],
    });
    expect(row?.loginAt).toBeNull();
    expect(board.counts.present).toBe(1);
    expect(board.counts.late).toBe(0);

    const closed = await signOff(prisma, {
      actorId: executive.id,
      now: new Date("2026-08-17T09:00:00.000Z"),
    });
    expect(closed.signOffAt?.toISOString()).toBe("2026-08-17T09:00:00.000Z");

    await expect(
      signOff(prisma, { actorId: executive.id, now: leftEarly }),
    ).rejects.toThrow(ATTENDANCE_ERRORS.ALREADY_SIGNED_OFF);

    const after = await getAttendanceBoard(prisma, {
      workDate: "2026-08-17",
      now: onTime,
    });
    expect(after.rows.find((item) => item.userId === executive.id)).toMatchObject({
      status: "PRESENT",
      working: "7h 55m",
      leftEarlyAt: null,
      tags: [],
    });
  });

  it("marks Late after the grace window and Left early before the last 15 minutes", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    await clockIn(prisma, { actorId: executive.id, now: late });
    await signOff(prisma, { actorId: executive.id, now: leftEarly });

    const board = await getAttendanceBoard(prisma, {
      workDate: "2026-08-17",
      now: late,
    });
    expect(board.rows.find((item) => item.userId === executive.id)).toMatchObject({
      status: "PRESENT",
      lateAt: "07:22",
      leftEarlyAt: "14:30",
      working: "7h 8m",
      tags: ["Late 22m", "Left early 30m"],
    });
    expect(board.counts.late).toBe(1);
    expect(board.counts.earlyLeave).toBe(1);
  });

  it("snapshots the first sign-in in the shift and ignores later logins", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    const first = new Date("2026-08-17T01:02:00.000Z");
    await snapshotFirstAttendanceLogin(prisma, {
      userId: executive.id,
      at: first,
    });
    await snapshotFirstAttendanceLogin(prisma, {
      userId: executive.id,
      at: late,
    });

    const board = await getAttendanceBoard(prisma, {
      workDate: "2026-08-17",
      now: onTime,
    });
    expect(board.rows.find((item) => item.userId === executive.id)).toMatchObject({
      status: "ABSENT",
      loginAt: "07:02",
    });
  });

  it("keeps a Monday after-midnight clock-in on the Sunday Night work date", async () => {
    const { executive } = await seedRosteredShift(prisma, {
      shiftId: "shift-night",
      workDate: "2026-08-23",
      openSunday: true,
    });
    const mondayAtTwo = new Date("2026-08-23T20:00:00.000Z");

    await snapshotFirstAttendanceLogin(prisma, {
      userId: executive.id,
      at: mondayAtTwo,
    });
    const present = await clockIn(prisma, {
      actorId: executive.id,
      now: mondayAtTwo,
    });

    expect(present).toMatchObject({
      workDate: "2026-08-23",
      status: "PRESENT",
      firstLoginAt: mondayAtTwo,
      clockInAt: mondayAtTwo,
    });
    const sundayBoard = await getAttendanceBoard(prisma, {
      workDate: "2026-08-23",
      now: mondayAtTwo,
    });
    expect(
      sundayBoard.rows.find((item) => item.userId === executive.id),
    ).toMatchObject({
      workDate: "2026-08-23",
      shiftName: "Night",
      loginAt: "02:00",
      status: "PRESENT",
    });
    const mondayBoard = await getAttendanceBoard(prisma, {
      workDate: "2026-08-24",
      now: mondayAtTwo,
    });
    expect(
      mondayBoard.rows.some((item) => item.userId === executive.id),
    ).toBe(false);
  });

  it("blocks sign-off until assigned actionable tickets are closed", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    const ticket = await createAssignedTicket(prisma, executive.id);

    await expect(
      signOff(prisma, { actorId: executive.id, now: leftEarly }),
    ).rejects.toThrow(ATTENDANCE_ERRORS.OPEN_WORK);

    await prisma.ticket.update({
      where: { id: ticket.id },
      data: { status: "CLOSED" },
    });
    await expect(
      signOff(prisma, { actorId: executive.id, now: leftEarly }),
    ).resolves.toMatchObject({ signOffAt: leftEarly });
  });

  it("blocks sign-off while a sent handover is waiting for acknowledgment", async () => {
    const { executive } = await seedRosteredMorning(prisma);
    await clockIn(prisma, { actorId: executive.id, now: onTime });
    const incoming = await prisma.user.create({
      data: {
        employeeId: "1511",
        name: "Incoming Executive",
        designation: "Executive",
        role: "CS_EXECUTIVE",
        accountStatus: "ACTIVE",
      },
    });
    const pending = await prisma.ticketHandover.create({
      data: {
        fromUserId: executive.id,
        toUserId: incoming.id,
        shiftId: "shift-evening",
        workDate: new Date("2026-08-17T00:00:00.000Z"),
        summary: "Waiting for acknowledgment.",
      },
    });

    await expect(
      signOff(prisma, { actorId: executive.id, now: leftEarly }),
    ).rejects.toThrow(ATTENDANCE_ERRORS.OPEN_WORK);
    await expect(
      getClockMenuState(prisma, { userId: executive.id, now: leftEarly }),
    ).resolves.toMatchObject({
      action: "signOff",
      assignedTicketCount: 0,
      blocksSignOff: true,
    });

    await prisma.ticketHandover.update({
      where: { id: pending.id },
      data: { status: "ACCEPTED", acceptedAt: leftEarly },
    });
    await expect(
      signOff(prisma, { actorId: executive.id, now: leftEarly }),
    ).resolves.toMatchObject({ signOffAt: leftEarly });
  });
  it("builds monthly shift, exception, break, working, and overtime details", async () => {
    const { admin, executive } = await seedRosteredMorning(prisma);
    await clockIn(prisma, { actorId: executive.id, now: late });
    await signOff(prisma, { actorId: executive.id, now: leftEarly });
    await prisma.availabilityInterval.create({
      data: {
        userId: executive.id,
        workDate: new Date("2026-08-17T00:00:00.000Z"),
        status: "ON_BREAK",
        startedAt: new Date("2026-08-17T05:00:00.000Z"),
        endedAt: new Date("2026-08-17T05:30:00.000Z"),
      },
    });
    await prisma.overtimeEntry.create({
      data: {
        userId: executive.id,
        workDate: new Date("2026-08-17T00:00:00.000Z"),
        shiftId: "shift-morning",
        extraMinutes: 120,
        source: "ASSIGNED",
        status: "APPROVED",
        createdById: admin.id,
      },
    });

    const monthly = await getMonthlyAttendanceRecord(prisma, {
      month: "2026-08",
      now: leftEarly,
    });
    const person = monthly.people.find((item) => item.userId === executive.id);

    expect(person).toMatchObject({
      lateDays: 1,
      earlyLeaveDays: 1,
      breakDays: 1,
      breakMinutes: 30,
      workingMinutes: 398,
      overtimeDays: 1,
      overtimeMinutes: 120,
    });
    expect(person?.dayDetails["2026-08-17"]).toMatchObject({
      status: "PRESENT",
      shiftId: "shift-morning",
      shiftName: "Morning",
      shiftStartTime: "07:00",
      shiftEndTime: "15:00",
      lateMinutes: 22,
      leftEarlyMinutes: 30,
      breakMinutes: 30,
      workingMinutes: 398,
      overtimeMinutes: 120,
    });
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
    gmailThreadId: "attendance-open-work",
    gmailMessageId: "attendance-open-work-message",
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
  return seedRosteredShift(prisma);
}

async function seedRosteredShift(
  prisma: PrismaClient,
  assignment: {
    shiftId?: string;
    workDate?: string;
    openSunday?: boolean;
  } = {},
) {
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
  if (assignment.openSunday) {
    await setWeeklyHolidayEnabled(prisma, {
      actorId: admin.id,
      date: assignment.workDate ?? "2026-08-23",
      enabled: false,
      now: onTime,
    });
  }
  await assignRosterSlot(prisma, {
    actorId: admin.id,
    weekId: week.id,
    userId: executive.id,
    shiftId: assignment.shiftId ?? "shift-morning",
    workDate: assignment.workDate ?? "2026-08-17",
  });
  return { admin, executive };
}

