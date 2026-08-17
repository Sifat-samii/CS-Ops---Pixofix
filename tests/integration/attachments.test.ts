import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { MemoryAntivirus } from "../../lib/antivirus/memory";
import {
  ingestAttachment,
  signedDownloadUrl,
} from "../../lib/attachments/pipeline";
import { MemoryObjectStore } from "../../lib/storage/memory";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

describe("email attachment pipeline", () => {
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

  it("promotes a clean file and denies cross-user download", async () => {
    const { ticket, mailboxId, executiveId, otherId } = await seedTicket(prisma);
    const store = new MemoryObjectStore();
    const attachment = await ingestAttachment(
      prisma,
      store,
      new MemoryAntivirus("CLEAN"),
      {
        ticketId: ticket.id,
        mailboxId,
        fileName: "error.pdf",
        mimeType: "application/pdf",
        body: Buffer.from("%PDF-clean"),
      },
    );

    expect(attachment.scanStatus).toBe("CLEAN");
    await expect(
      signedDownloadUrl(prisma, store, {
        attachmentId: attachment.id,
        requesterId: executiveId,
        role: "CS_EXECUTIVE",
      }),
    ).resolves.toContain("https://files.local/");
    await expect(
      signedDownloadUrl(prisma, store, {
        attachmentId: attachment.id,
        requesterId: otherId,
        role: "CS_EXECUTIVE",
      }),
    ).rejects.toThrow(/not available/);
  });

  it("never exposes an infected file", async () => {
    const { ticket, mailboxId, executiveId } = await seedTicket(prisma);
    const store = new MemoryObjectStore();
    const attachment = await ingestAttachment(
      prisma,
      store,
      new MemoryAntivirus("INFECTED"),
      {
        ticketId: ticket.id,
        mailboxId,
        fileName: "payload.pdf",
        mimeType: "application/pdf",
        body: Buffer.from("infected"),
      },
    );
    expect(attachment.scanStatus).toBe("INFECTED");
    await expect(
      signedDownloadUrl(prisma, store, {
        attachmentId: attachment.id,
        requesterId: executiveId,
        role: "CS_EXECUTIVE",
      }),
    ).rejects.toThrow(/not available/);
  });
});

async function seedTicket(prisma: PrismaClient) {
  const mailbox = await prisma.emailMailbox.create({
    data: { address: "support@pixofix.test", googleUserId: "g-1" },
  });
  const { ticket } = await ingestInboundEmail(prisma, {
    mailboxId: mailbox.id,
    gmailThreadId: "th-att",
    gmailMessageId: "m-att",
    subject: "Attachment",
    customerEmail: "ada@example.com",
    fromAddress: "ada@example.com",
    toAddresses: ["support@pixofix.test"],
    textBody: "See attached",
    sentAt: new Date(),
  });
  const executive = await prisma.user.create({
    data: {
      employeeId: "1348",
      name: "Exec",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  });
  const other = await prisma.user.create({
    data: {
      employeeId: "1349",
      name: "Other",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  });
  await prisma.ticketAssignment.create({
    data: { ticketId: ticket.id, assigneeId: executive.id },
  });
  return {
    ticket,
    mailboxId: mailbox.id,
    executiveId: executive.id,
    otherId: other.id,
  };
}
