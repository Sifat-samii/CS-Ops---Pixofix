import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { ASSIGNMENT_ERRORS } from "../../lib/tickets/domain/assignment";
import {
  ingestInboundEmail,
  takeTicket,
} from "../../lib/tickets/server/ticket-service";

describe("takeTicket", () => {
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

  it("lets an executive take an unassigned ticket", async () => {
    const mailbox = await createMailbox(prisma);
    const executive = await createUser(prisma, "CS_EXECUTIVE", "1348");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "take-me", "msg-1"),
    );

    const result = await takeTicket(prisma, {
      ticketId: ticket.id,
      actor: executive,
    });

    expect(result.assignment?.assigneeId).toBe(executive.id);
    expect(result.assignment?.source).toBe("SELF");
  });

  it("throws when a second executive tries to take the same ticket", async () => {
    const mailbox = await createMailbox(prisma);
    const first = await createUser(prisma, "CS_EXECUTIVE", "1348");
    const second = await createUser(prisma, "CS_EXECUTIVE", "1349");
    const { ticket } = await ingestInboundEmail(
      prisma,
      inbound(mailbox.id, "taken", "msg-2"),
    );

    await takeTicket(prisma, { ticketId: ticket.id, actor: first });

    await expect(
      takeTicket(prisma, { ticketId: ticket.id, actor: second }),
    ).rejects.toThrow(ASSIGNMENT_ERRORS.ALREADY_ASSIGNED);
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

function inbound(
  mailboxId: string,
  threadId: string,
  messageId: string,
  overrides: Partial<{
    subject: string;
    fromAddress: string;
    textBody: string;
    customerEmail: string;
  }> = {},
) {
  const fromAddress = overrides.fromAddress ?? "customer@example.com";
  return {
    mailboxId,
    gmailThreadId: threadId,
    gmailMessageId: messageId,
    fromAddress,
    customerEmail: overrides.customerEmail ?? fromAddress,
    customerName: "Jordan Blake",
    toAddresses: ["support@pixofix.test"],
    subject: overrides.subject ?? "Help needed",
    textBody: overrides.textBody ?? "Please assist.",
    sentAt: new Date("2026-08-23T10:00:00.000Z"),
  };
}
