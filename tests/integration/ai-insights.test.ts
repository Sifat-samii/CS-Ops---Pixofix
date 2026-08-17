import { PGliteBridge, pushMigrations } from "prisma-pglite-bridge";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../../generated/prisma/client";
import { analyzeTicket } from "../../lib/ai/analyze-ticket";
import type { AiProvider } from "../../lib/ai/schema";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";

describe("advisory AI insights", () => {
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

  it("stores a ready insight without changing ticket status", async () => {
    const ticket = await seed(prisma);
    const provider: AiProvider = {
      async analyze() {
        return {
          category: "Technical",
          priority: "HIGH",
          sentiment: "negative",
          summary: "VPN is down.",
          suggestedReply: "We are investigating your VPN issue.",
          confidence: 0.9,
        };
      },
    };

    const insight = await analyzeTicket(prisma, provider, ticket.id);
    const unchanged = await prisma.ticket.findUniqueOrThrow({
      where: { id: ticket.id },
    });
    expect(insight.status).toBe("READY");
    expect(unchanged.status).toBe("NEW");
  });

  it("records a failed insight when the model is unavailable", async () => {
    const ticket = await seed(prisma);
    const provider: AiProvider = {
      async analyze() {
        throw new Error("offline");
      },
    };
    const insight = await analyzeTicket(prisma, provider, ticket.id);
    expect(insight.status).toBe("FAILED");
    await expect(prisma.ticket.count()).resolves.toBe(1);
  });
});

async function seed(prisma: PrismaClient) {
  const mailbox = await prisma.emailMailbox.create({
    data: { address: "support@pixofix.test", googleUserId: "g-1" },
  });
  const { ticket } = await ingestInboundEmail(prisma, {
    mailboxId: mailbox.id,
    gmailThreadId: "th-ai",
    gmailMessageId: "m-ai",
    subject: "VPN",
    customerEmail: "ada@example.com",
    fromAddress: "ada@example.com",
    toAddresses: ["support@pixofix.test"],
    textBody: "VPN is down",
    sentAt: new Date(),
  });
  return ticket;
}
