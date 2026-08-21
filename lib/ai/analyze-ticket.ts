import type { PrismaClient } from "../../generated/prisma/client";
import type { AiProvider } from "./schema";

export async function analyzeTicket(
  prisma: PrismaClient,
  provider: AiProvider,
  ticketId: string,
) {
  const ticket = await prisma.ticket.findUniqueOrThrow({
    where: { id: ticketId },
    include: { messages: { orderBy: { sentAt: "asc" }, take: 20 } },
  });
  if (!ticket.actionable) {
    return null;
  }
  const first = ticket.messages[0];
  if (!first) {
    return prisma.aiInsight.create({
      data: {
        ticketId,
        model: process.env.OLLAMA_MODEL ?? "qwen3:8b",
        status: "FAILED",
      },
    });
  }

  const thread = ticket.messages
    .map((message) => `${message.fromAddress}\n${message.textBody}`)
    .join("\n\n")
    .slice(0, 12_000);

  try {
    const result = await provider.analyze({
      subject: ticket.subject,
      textBody: thread,
    });
    return prisma.aiInsight.create({
      data: {
        ticketId,
        model: process.env.OLLAMA_MODEL ?? "qwen3:8b",
        status: "READY",
        category: result.category,
        priority: result.priority,
        sentiment: result.sentiment,
        summary: result.summary,
        suggestedReply: result.suggestedReply,
        confidence: result.confidence,
      },
    });
  } catch {
    return prisma.aiInsight.create({
      data: {
        ticketId,
        model: process.env.OLLAMA_MODEL ?? "qwen3:8b",
        status: "FAILED",
      },
    });
  }
}
