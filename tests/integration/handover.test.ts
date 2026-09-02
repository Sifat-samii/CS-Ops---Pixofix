import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { HANDOVER_ERRORS } from "../../lib/handover/domain/errors";
import {
  handoverAcceptedKey,
  handoverDeclinedKey,
  handoverReceivedKey,
} from "../../lib/notifications/domain/dedupe-keys";
import { BASE_SHIFTS } from "../../lib/roster/domain/base-shifts";
import {
  acceptHandover,
  cancelHandover,
  createHandover,
  declineHandover,
  listHandoverRecipients,
} from "../../lib/handover/server/handover-service";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";
import { reassignTicket } from "../../lib/tickets/server/assignment-service";
import { listTicketActivity } from "../../lib/tickets/server/ticket-activity";

const NOW = new Date("2026-08-24T08:00:00.000Z"); // 14:00 Asia/Dhaka
const WORK_DATE = new Date("2026-08-24T00:00:00.000Z");

describe("shift ticket handover", () => {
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

  it("creates a pending batch without changing ticket ownership", async () => {
    const scenario = await seedScenario(prisma);

    const handover = await createHandover(prisma, {
      actor: scenario.outgoing,
      toUserId: scenario.incoming.id,
      ticketIds: [scenario.ticket.id],
      summary: "Still needs a client update.",
      now: NOW,
    });

    const assignment = await prisma.ticketAssignment.findUniqueOrThrow({
      where: { ticketId: scenario.ticket.id },
    });
    expect(handover.status).toBe("PENDING");
    expect(handover.items).toHaveLength(1);
    expect(assignment.assigneeId).toBe(scenario.outgoing.id);
    await expect(
      prisma.notification.findUnique({
        where: { dedupeKey: handoverReceivedKey(handover.id) },
      }),
    ).resolves.toMatchObject({ userId: scenario.incoming.id });
  });

  it("targets Monday Morning while the running Night shift still belongs to Sunday", async () => {
    const mondayAtTwo = new Date("2026-08-23T20:00:00.000Z");
    const scenario = await seedScenario(prisma, {
      incomingShiftId: "shift-morning",
    });

    const handover = await createHandover(prisma, {
      actor: scenario.outgoing,
      toUserId: scenario.incoming.id,
      ticketIds: [scenario.ticket.id],
      summary: "Ready for the Monday morning shift.",
      now: mondayAtTwo,
    });

    expect(handover).toMatchObject({
      shiftId: "shift-morning",
      workDate: WORK_DATE,
      status: "PENDING",
    });
  });

  it("moves ticket ownership only when the incoming executive accepts", async () => {
    const scenario = await seedScenario(prisma);
    const handover = await createHandover(prisma, {
      actor: scenario.outgoing,
      toUserId: scenario.incoming.id,
      ticketIds: [scenario.ticket.id],
      summary: "Still needs a client update.",
      now: NOW,
    });

    await acceptHandover(prisma, {
      actor: scenario.incoming,
      handoverId: handover.id,
    });

    const [accepted, assignment] = await Promise.all([
      prisma.ticketHandover.findUniqueOrThrow({ where: { id: handover.id } }),
      prisma.ticketAssignment.findUniqueOrThrow({
        where: { ticketId: scenario.ticket.id },
      }),
    ]);
    expect(accepted.status).toBe("ACCEPTED");
    expect(accepted.acceptedAt).not.toBeNull();
    expect(assignment).toMatchObject({
      assigneeId: scenario.incoming.id,
      source: "HANDOVER",
    });
    await expect(
      prisma.notification.findUnique({
        where: { dedupeKey: handoverAcceptedKey(handover.id) },
      }),
    ).resolves.toMatchObject({ userId: scenario.outgoing.id });
    await expect(
      listTicketActivity(prisma, scenario.ticket.id),
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "ASSIGNMENT",
          title: "Handover accepted",
        }),
      ]),
    );
  });

  it("returns a declined batch to the sender without changing ownership", async () => {
    const scenario = await seedScenario(prisma);
    const handover = await createHandover(prisma, {
      actor: scenario.outgoing,
      toUserId: scenario.incoming.id,
      ticketIds: [scenario.ticket.id],
      summary: "Still needs a client update.",
      now: NOW,
    });

    await declineHandover(prisma, {
      actor: scenario.incoming,
      handoverId: handover.id,
      reason: "The client context is incomplete.",
    });

    const [declined, assignment] = await Promise.all([
      prisma.ticketHandover.findUniqueOrThrow({ where: { id: handover.id } }),
      prisma.ticketAssignment.findUniqueOrThrow({
        where: { ticketId: scenario.ticket.id },
      }),
    ]);
    expect(declined).toMatchObject({
      status: "DECLINED",
      declineReason: "The client context is incomplete.",
    });
    expect(assignment.assigneeId).toBe(scenario.outgoing.id);
    await expect(
      prisma.notification.findUnique({
        where: { dedupeKey: handoverDeclinedKey(handover.id) },
      }),
    ).resolves.toMatchObject({ userId: scenario.outgoing.id });
  });

  it("rejects a second pending handover for the same ticket", async () => {
    const scenario = await seedScenario(prisma);
    const input = {
      actor: scenario.outgoing,
      toUserId: scenario.incoming.id,
      ticketIds: [scenario.ticket.id],
      summary: "Still needs a client update.",
      now: NOW,
    };
    await createHandover(prisma, input);

    await expect(createHandover(prisma, input)).rejects.toThrow(
      HANDOVER_ERRORS.PENDING_EXISTS,
    );
  });

  it("lists every active CS executive with their published shift tag", async () => {
    const scenario = await seedScenario(prisma);
    const morning = await createUser(prisma, "CS_EXECUTIVE", "9005");
    await prisma.rosterSlot.create({
      data: {
        rosterWeekId: scenario.week.id,
        userId: morning.id,
        shiftId: "shift-morning",
        workDate: WORK_DATE,
      },
    });

    const recipients = await listHandoverRecipients(prisma, {
      excludeUserId: scenario.outgoing.id,
      now: NOW,
    });

    expect(recipients.map((row) => row.id)).toEqual([
      morning.id,
      scenario.incoming.id,
      scenario.outsider.id,
    ]);
    expect(recipients.find((row) => row.id === morning.id)).toMatchObject({
      shiftId: "shift-morning",
      shiftName: "Morning",
    });
    expect(recipients.find((row) => row.id === scenario.incoming.id)).toMatchObject({
      shiftId: "shift-evening",
      shiftName: "Evening",
      present: true,
    });
    expect(recipients.find((row) => row.id === scenario.outsider.id)).toMatchObject({
      shiftId: null,
      shiftName: null,
    });
    expect(recipients.some((row) => row.id === scenario.admin.id)).toBe(false);
    expect(recipients.some((row) => row.id === scenario.outgoing.id)).toBe(false);
  });

  it("lets the sender hand over to an executive who is not rostered on the next shift", async () => {
    const scenario = await seedScenario(prisma);

    const handover = await createHandover(prisma, {
      actor: scenario.outgoing,
      toUserId: scenario.outsider.id,
      ticketIds: [scenario.ticket.id],
      summary: "Still needs a client update.",
      now: NOW,
    });

    expect(handover).toMatchObject({
      toUserId: scenario.outsider.id,
      shiftId: "shift-evening",
      workDate: WORK_DATE,
      status: "PENDING",
    });
    await expect(
      prisma.ticketAssignment.findUniqueOrThrow({
        where: { ticketId: scenario.ticket.id },
      }),
    ).resolves.toMatchObject({ assigneeId: scenario.outgoing.id });
  });

  it("stores the recipient's published shift when they are on the current window", async () => {
    const scenario = await seedScenario(prisma);
    const morning = await createUser(prisma, "CS_EXECUTIVE", "9005");
    await prisma.rosterSlot.create({
      data: {
        rosterWeekId: scenario.week.id,
        userId: morning.id,
        shiftId: "shift-morning",
        workDate: WORK_DATE,
      },
    });

    const handover = await createHandover(prisma, {
      actor: scenario.outgoing,
      toUserId: morning.id,
      ticketIds: [scenario.ticket.id],
      summary: "Cover until evening.",
      now: NOW,
    });

    expect(handover).toMatchObject({
      toUserId: morning.id,
      shiftId: "shift-morning",
      workDate: WORK_DATE,
    });
  });

  it("rejects a recipient who is not an active CS executive", async () => {
    const scenario = await seedScenario(prisma);

    await expect(
      createHandover(prisma, {
        actor: scenario.outgoing,
        toUserId: scenario.admin.id,
        ticketIds: [scenario.ticket.id],
        summary: "Still needs a client update.",
        now: NOW,
      }),
    ).rejects.toThrow(HANDOVER_ERRORS.NOT_INCOMING);
  });

  it("lets the sender cancel a pending batch without changing ownership", async () => {
    const scenario = await seedScenario(prisma);
    const handover = await createHandover(prisma, {
      actor: scenario.outgoing,
      toUserId: scenario.incoming.id,
      ticketIds: [scenario.ticket.id],
      summary: "Still needs a client update.",
      now: NOW,
    });

    await cancelHandover(prisma, {
      actor: scenario.outgoing,
      handoverId: handover.id,
    });

    const [cancelled, assignment] = await Promise.all([
      prisma.ticketHandover.findUniqueOrThrow({ where: { id: handover.id } }),
      prisma.ticketAssignment.findUniqueOrThrow({
        where: { ticketId: scenario.ticket.id },
      }),
    ]);
    expect(cancelled.status).toBe("CANCELLED");
    expect(assignment.assigneeId).toBe(scenario.outgoing.id);
  });

  it("lets Admin cancel a stuck pending batch without changing ownership", async () => {
    const scenario = await seedScenario(prisma);
    const handover = await createHandover(prisma, {
      actor: scenario.outgoing,
      toUserId: scenario.incoming.id,
      ticketIds: [scenario.ticket.id],
      summary: "Still needs a client update.",
      now: NOW,
    });

    await cancelHandover(prisma, {
      actor: scenario.admin,
      handoverId: handover.id,
    });

    await expect(
      prisma.ticketHandover.findUniqueOrThrow({ where: { id: handover.id } }),
    ).resolves.toMatchObject({ status: "CANCELLED" });
    await expect(
      prisma.ticketAssignment.findUniqueOrThrow({
        where: { ticketId: scenario.ticket.id },
      }),
    ).resolves.toMatchObject({ assigneeId: scenario.outgoing.id });
  });

  it("lets Admin cancel a stuck pending batch by reassigning its ticket", async () => {
    const scenario = await seedScenario(prisma);
    const handover = await createHandover(prisma, {
      actor: scenario.outgoing,
      toUserId: scenario.incoming.id,
      ticketIds: [scenario.ticket.id],
      summary: "Still needs a client update.",
      now: NOW,
    });

    await reassignTicket(prisma, {
      actor: scenario.admin,
      ticketId: scenario.ticket.id,
      assigneeId: scenario.outsider.id,
    });

    const [cancelled, assignment] = await Promise.all([
      prisma.ticketHandover.findUniqueOrThrow({ where: { id: handover.id } }),
      prisma.ticketAssignment.findUniqueOrThrow({
        where: { ticketId: scenario.ticket.id },
      }),
    ]);
    expect(cancelled.status).toBe("CANCELLED");
    expect(assignment).toMatchObject({
      assigneeId: scenario.outsider.id,
      source: "ADMIN",
    });
  });
});

async function seedScenario(
  prisma: PrismaClient,
  input: { incomingShiftId?: string } = {},
) {
  const admin = await createUser(prisma, "ADMIN", "9001");
  const outgoing = await createUser(prisma, "CS_EXECUTIVE", "9002");
  const incoming = await createUser(prisma, "CS_EXECUTIVE", "9003");
  const outsider = await createUser(prisma, "CS_EXECUTIVE", "9004");
  await prisma.shift.createMany({ data: [...BASE_SHIFTS] });
  const week = await prisma.rosterWeek.create({
    data: {
      weekStart: WORK_DATE,
      weekEnd: new Date("2026-08-30T00:00:00.000Z"),
      isoWeekYear: 2026,
      isoWeek: 35,
      status: "PUBLISHED",
      createdById: admin.id,
      publishedAt: NOW,
    },
  });
  await prisma.rosterSlot.create({
    data: {
      rosterWeekId: week.id,
      userId: incoming.id,
      shiftId: input.incomingShiftId ?? "shift-evening",
      workDate: WORK_DATE,
    },
  });
  await prisma.availabilityInterval.create({
    data: {
      userId: incoming.id,
      workDate: WORK_DATE,
      status: "ONLINE",
      startedAt: new Date("2026-08-24T07:30:00.000Z"),
    },
  });
  const mailbox = await prisma.emailMailbox.create({
    data: {
      address: "support@pixofix.test",
      googleUserId: "google-support",
    },
  });
  const { ticket } = await ingestInboundEmail(prisma, {
    mailboxId: mailbox.id,
    gmailThreadId: "handover-thread",
    gmailMessageId: "handover-message",
    fromAddress: "client@example.com",
    customerEmail: "client@example.com",
    customerName: "Jordan Blake",
    toAddresses: ["support@pixofix.test"],
    subject: "Revision needed",
    textBody: "Please update the final image.",
    sentAt: new Date("2026-08-24T06:00:00.000Z"),
  });
  await prisma.ticketAssignment.create({
    data: {
      ticketId: ticket.id,
      assigneeId: outgoing.id,
      source: "SELF",
    },
  });
  return { admin, outgoing, incoming, outsider, ticket, week };
}

async function createUser(
  prisma: PrismaClient,
  role: "ADMIN" | "CS_EXECUTIVE",
  employeeId: string,
) {
  return prisma.user.create({
    data: {
      employeeId,
      name: `User ${employeeId}`,
      designation: role === "ADMIN" ? "Administrator" : "CS Executive",
      role,
      accountStatus: "ACTIVE",
    },
  });
}
