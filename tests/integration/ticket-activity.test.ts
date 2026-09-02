import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import {
  applyAiTriage,
  changeTicketStatus,
  ingestInboundEmail,
  recordAgentReply,
} from "../../lib/tickets/server/ticket-service";
import { listTicketActivity } from "../../lib/tickets/server/ticket-activity";

describe("listTicketActivity", () => {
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

  it("returns chronological status, assignment, triage, AI, and first-response items", async () => {
    const mailbox = await createMailbox(prisma);
    const admin = await createUser(prisma, "ADMIN");
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1348");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "activity", "msg-1"),
    );

    await changeTicketStatus(prisma, {
      ticketId: ticket.id,
      toStatus: "OPEN",
      actor: admin,
      reason: "Triage",
    });

    await prisma.ticketAssignment.create({
      data: {
        ticketId: ticket.id,
        assigneeId: executive.id,
        source: "ADMIN",
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        targetId: executive.id,
        ticketId: ticket.id,
        action: "TICKET_ASSIGNED",
        details: { ticketId: ticket.id, source: "ADMIN" },
      },
    });

    const insight = await prisma.aiInsight.create({
      data: {
        ticketId: ticket.id,
        model: "test",
        status: "READY",
        category: "General",
        priority: "MEDIUM",
        summary: "Summary",
        suggestedReply: "Reply",
      },
    });
    await applyAiTriage(prisma, {
      ticketId: ticket.id,
      actor: admin,
      insightId: insight.id,
    });

    const replied = await recordAgentReply(prisma, {
      ticketId: ticket.id,
      actor: executive,
      gmailMessageId: "msg-out",
      fromAddress: "support@pixofix.test",
      toAddresses: ["customer@example.com"],
      subject: "Re: Help needed",
      textBody: "We are on it.",
      sentAt: new Date("2100-08-23T12:00:00.000Z"),
    });

    const activity = await listTicketActivity(prisma, ticket.id);
    const kinds = activity.map((item) => item.kind);

    expect(kinds).toContain("STATUS");
    expect(kinds).toContain("ASSIGNMENT");
    expect(kinds).toContain("AI_TRIAGE");
    expect(kinds).toContain("FIRST_RESPONSE");
    expect(activity.at(-1)?.kind).toBe("FIRST_RESPONSE");
    expect(activity.at(-1)?.at).toEqual(replied.firstRespondedAt);
  });
});

async function createMailbox(prisma: PrismaClient) {
  return prisma.emailMailbox.create({
    data: {
      address: "support@pixofix.test",
      googleUserId: "google-support",
    },
  });
}

async function createUser(
  prisma: PrismaClient,
  role: "ADMIN" | "CS_EXECUTIVE",
  employeeId = role === "ADMIN" ? "2061" : "1348",
) {
  return prisma.user.create({
    data: {
      employeeId,
      name: role === "ADMIN" ? "Admin User" : "Executive",
      designation: role === "ADMIN" ? "Administrator" : "CS Executive",
      role,
      accountStatus: "ACTIVE",
    },
  });
}

function inbound(mailboxId: string, threadId: string, messageId: string) {
  const fromAddress = "customer@example.com";
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    fromAddress,
    customerEmail: fromAddress,
    customerName: "Jordan Blake",
    toAddresses: ["support@pixofix.test"],
    subject: "Help needed",
    textBody: "Please assist.",
    sentAt: new Date("2026-08-23T10:00:00.000Z"),
  };
}
