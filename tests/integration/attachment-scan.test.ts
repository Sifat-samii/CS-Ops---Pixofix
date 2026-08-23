import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ClamAvScanner, EICAR } from "../../lib/antivirus/clamav";
import { MemoryAntivirus } from "../../lib/antivirus/memory";
import {
  ingestAttachment,
  signedDownloadUrl,
} from "../../lib/attachments/pipeline";
import { MinioObjectStore, minioConfigFromEnv } from "../../lib/storage/minio";
import { MemoryObjectStore } from "../../lib/storage/memory";
import { PrismaClient } from "../../generated/prisma/client";
import { ingestInboundEmail, InboundEmailSkippedError } from "../../lib/tickets/server/ticket-service";
import {
  getExcludedSenders,
  setExcludedSenders,
} from "../../lib/settings/excluded-senders";

describe("attachment scan adapters", () => {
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

  it("marks EICAR as infected with the memory scanner override", async () => {
    const { ticket, mailboxId, executiveId } = await seedTicket(prisma);
    const attachment = await ingestAttachment(
      prisma,
      new MemoryObjectStore(),
      new MemoryAntivirus("INFECTED"),
      {
        ticketId: ticket.id,
        mailboxId,
        fileName: "eicar.txt",
        mimeType: "text/plain",
        body: Buffer.from(EICAR),
      },
    );
    expect(attachment.scanStatus).toBe("INFECTED");
    await expect(
      signedDownloadUrl(prisma, new MemoryObjectStore(), {
        attachmentId: attachment.id,
        requesterId: executiveId,
        role: "CS_EXECUTIVE",
      }),
    ).rejects.toThrow(/not available/);
  });

  it.runIf(Boolean(minioConfigFromEnv()))(
    "uploads to MinIO and returns a signed download URL",
    async () => {
      const config = minioConfigFromEnv();
      if (!config) {
        return;
      }
      const { ticket, mailboxId, executiveId } = await seedTicket(prisma);
      const store = new MinioObjectStore(config);
      const attachment = await ingestAttachment(
        prisma,
        store,
        new MemoryAntivirus("CLEAN"),
        {
          ticketId: ticket.id,
          mailboxId,
          fileName: "proof.pdf",
          mimeType: "application/pdf",
          body: Buffer.from("%PDF-1.4"),
        },
      );
      const url = await signedDownloadUrl(prisma, store, {
        attachmentId: attachment.id,
        requesterId: executiveId,
        role: "CS_EXECUTIVE",
      });
      expect(url).toMatch(/^https?:\/\//);
    },
  );

  it.runIf(Boolean(process.env.CLAMAV_HOST))(
    "scans clean and infected payloads through ClamAV",
    async () => {
      const host = process.env.CLAMAV_HOST;
      if (!host) {
        return;
      }
      const port = Number(process.env.CLAMAV_PORT ?? 3310);
      const scanner = new ClamAvScanner(host, port);
      await expect(scanner.scan(Buffer.from("clean-file"))).resolves.toBe(
        "CLEAN",
      );
      await expect(scanner.scan(Buffer.from(EICAR))).resolves.toBe("INFECTED");
    },
  );
});

describe("ingest resilience", () => {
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

  it("attaches inbound mail to an existing ticket by subject number when thread ids differ", async () => {
    const admin = await prisma.user.create({
      data: {
        employeeId: "1001",
        name: "Admin",
        designation: "Admin",
        role: "ADMIN",
        accountStatus: "ACTIVE",
      },
    });
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-subject" },
    });
    const first = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "thread-original",
      gmailMessageId: "msg-original",
      subject: "Initial request",
      customerEmail: "ada@example.com",
      fromAddress: "ada@example.com",
      toAddresses: ["support@pixofix.test"],
      textBody: "Please help",
      sentAt: new Date("2026-08-23T10:00:00.000Z"),
    });
    expect(first.ticket?.number).toBe("PXC-000001");

    const followUp = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "thread-mismatch",
      gmailMessageId: "msg-follow-up",
      subject: "Re: [#PXC-000001] follow up",
      customerEmail: "ada@example.com",
      fromAddress: "ada@example.com",
      toAddresses: ["support@pixofix.test"],
      textBody: "Any update?",
      sentAt: new Date("2026-08-23T11:00:00.000Z"),
    });

    expect(followUp.ticket?.id).toBe(first.ticket?.id);
    expect(followUp.messageCreated).toBe(true);
    const audit = await prisma.auditLog.findFirst({
      where: { action: "THREAD_ID_MISMATCH" },
    });
    expect(audit?.details).toMatchObject({
      matchedTicketNumber: "PXC-000001",
      gmailThreadId: "thread-mismatch",
    });
    expect(audit?.actorId).toBe(admin.id);
  });

  it("skips ticket creation for excluded senders", async () => {
    const mailbox = await prisma.emailMailbox.create({
      data: { address: "support@pixofix.test", googleUserId: "g-excluded" },
    });
    await setExcludedSenders(prisma, ["spam@example.com"]);
    expect(await getExcludedSenders(prisma)).toEqual(["spam@example.com"]);

    const result = await ingestInboundEmail(prisma, {
      mailboxId: mailbox.id,
      gmailThreadId: "thread-spam",
      gmailMessageId: "msg-spam",
      subject: "Buy now",
      customerEmail: "spam@example.com",
      fromAddress: "spam@example.com",
      toAddresses: ["support@pixofix.test"],
      textBody: "Marketing",
      sentAt: new Date(),
    }).catch((error) => error);

    expect(result).toBeInstanceOf(InboundEmailSkippedError);
    expect(await prisma.ticket.count()).toBe(0);
  });
});

async function seedTicket(prisma: PrismaClient) {
  const mailbox = await prisma.emailMailbox.create({
    data: { address: "support@pixofix.test", googleUserId: "g-att-scan" },
  });
  const { ticket } = await ingestInboundEmail(prisma, {
    mailboxId: mailbox.id,
    gmailThreadId: "th-att-scan",
    gmailMessageId: "m-att-scan",
    subject: "Attachment",
    customerEmail: "ada@example.com",
    fromAddress: "ada@example.com",
    toAddresses: ["support@pixofix.test"],
    textBody: "See attached",
    sentAt: new Date(),
  });
  if (!ticket) {
    throw new Error("Expected ticket seed");
  }
  const executive = await prisma.user.create({
    data: {
      employeeId: "1348",
      name: "Exec",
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
  };
}
