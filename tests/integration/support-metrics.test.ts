import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { getSupportMetrics } from "../../lib/analytics/server/support-metrics";

describe("getSupportMetrics", () => {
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

  it("aggregates ticket, SLA, mailbox, category, and executive metrics", async () => {
    const policy = await prisma.slaPolicy.create({
      data: { priority: "MEDIUM", firstResponseMinutes: 60, resolutionMinutes: 480 },
    });
    const clientMailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "client-mailbox" },
    });
    const portalMailbox = await prisma.emailMailbox.create({
      data: { address: "orderdata@pixofix.test", googleUserId: "portal-mailbox" },
    });
    const alice = await createExecutive(prisma, "7101", "Alice Ahmed");
    const bob = await createExecutive(prisma, "7102", "Bob Hasan");

    const openTicket = await createTicket(prisma, {
      number: "TUUO-METRICS-1",
      mailboxId: clientMailbox.id,
      slaPolicyId: policy.id,
      createdAt: new Date("2026-08-02T01:00:00.000Z"),
      firstResponseDueAt: new Date("2026-08-02T02:00:00.000Z"),
      firstRespondedAt: new Date("2026-08-02T01:30:00.000Z"),
      category: "NEW_ORDER",
      actionable: true,
    });
    const resolvedTicket = await createTicket(prisma, {
      number: "TUUO-METRICS-2",
      mailboxId: portalMailbox.id,
      slaPolicyId: policy.id,
      createdAt: new Date("2026-08-03T02:00:00.000Z"),
      firstResponseDueAt: new Date("2026-08-03T03:00:00.000Z"),
      firstRespondedAt: new Date("2026-08-03T04:00:00.000Z"),
      resolvedAt: new Date("2026-08-04T02:00:00.000Z"),
      status: "RESOLVED",
      category: "REVISION",
      actionable: true,
    });
    await createTicket(prisma, {
      number: "TUUO-METRICS-3",
      mailboxId: clientMailbox.id,
      slaPolicyId: policy.id,
      createdAt: new Date("2026-08-05T01:00:00.000Z"),
      firstResponseDueAt: new Date("2026-08-05T02:00:00.000Z"),
      status: "CLOSED",
      category: "SYSTEM_NOTIFICATION",
      actionable: false,
    });
    await createTicket(prisma, {
      number: "TUUO-METRICS-OUTSIDE",
      mailboxId: clientMailbox.id,
      slaPolicyId: policy.id,
      createdAt: new Date("2026-07-20T01:00:00.000Z"),
      firstResponseDueAt: new Date("2026-07-20T02:00:00.000Z"),
      category: "FEEDBACK",
      actionable: true,
    });

    await prisma.ticketAssignment.createMany({
      data: [
        { ticketId: openTicket.id, assigneeId: alice.id, source: "ADMIN" },
        { ticketId: resolvedTicket.id, assigneeId: bob.id, source: "ADMIN" },
      ],
    });
    await prisma.slaEvent.create({
      data: {
        ticketId: resolvedTicket.id,
        kind: "FIRST_RESPONSE_BREACH",
        createdAt: new Date("2026-08-03T03:01:00.000Z"),
      },
    });

    const metrics = await getSupportMetrics(prisma, {
      from: new Date("2026-08-01T00:00:00.000Z"),
      to: new Date("2026-08-08T00:00:00.000Z"),
    });

    expect(metrics.openCount).toBe(2);
    expect(metrics.resolvedCount).toBe(1);
    expect(metrics.breachCount).toBe(1);
    expect(metrics.slaComplianceFirstResponse).toBe(0.5);
    expect(metrics.workVsNoiseRatio).toBe(2);
    expect(metrics.byMailbox).toEqual({ client: 2, portal: 1 });
    expect(metrics.byCategory).toEqual({
      NEW_ORDER: 1,
      REVISION: 1,
      APPROVAL: 0,
      FEEDBACK: 0,
      COMMUNICATION: 0,
      INTERNAL_COMMUNICATION: 0,
      SYSTEM_NOTIFICATION: 1,
      OOO_BOUNCE: 0,
    });
    expect(metrics.byExecutive).toEqual([
      {
        userId: alice.id,
        name: "Alice Ahmed",
        assigned: 1,
        avgFirstResponseMs: 30 * 60 * 1_000,
        breaches: 0,
      },
      {
        userId: bob.id,
        name: "Bob Hasan",
        assigned: 1,
        avgFirstResponseMs: 2 * 60 * 60 * 1_000,
        breaches: 1,
      },
    ]);
  });
});

async function createExecutive(prisma: PrismaClient, employeeId: string, name: string) {
  return prisma.user.create({
    data: {
      employeeId,
      name,
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  });
}

function createTicket(
  prisma: PrismaClient,
  input: {
    number: string;
    mailboxId: string;
    slaPolicyId: string;
    createdAt: Date;
    firstResponseDueAt: Date;
    firstRespondedAt?: Date;
    resolvedAt?: Date;
    status?: "NEW" | "RESOLVED" | "CLOSED";
    category: "NEW_ORDER" | "REVISION" | "FEEDBACK" | "SYSTEM_NOTIFICATION";
    actionable: boolean;
  },
) {
  return prisma.ticket.create({
    data: {
      number: input.number,
      mailboxId: input.mailboxId,
      gmailThreadId: `thread-${input.number}`,
      subject: input.number,
      customerEmail: "client@example.com",
      status: input.status ?? "OPEN",
      priority: "MEDIUM",
      slaPolicyId: input.slaPolicyId,
      firstResponseDueAt: input.firstResponseDueAt,
      resolutionDueAt: new Date(input.createdAt.getTime() + 8 * 60 * 60 * 1_000),
      firstRespondedAt: input.firstRespondedAt,
      resolvedAt: input.resolvedAt,
      category: input.category,
      actionable: input.actionable,
      createdAt: input.createdAt,
    },
  });
}
