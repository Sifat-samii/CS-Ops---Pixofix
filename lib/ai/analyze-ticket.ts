import type { PrismaClient } from "../../generated/prisma/client";
import type { AiProvider } from "./schema";

export async function analyzeTicket(
  prisma: PrismaClient,
  provider: AiProvider,
  ticketId: string,
) {
  const ticket = await prisma.ticket.findUniqueOrThrow({
    where: { id: ticketId },
    include: { messages: { orderBy: { sentAt: "asc" }, take: 1 } },
  });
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

  try {
    const result = await provider.analyze({
      subject: ticket.subject,
      textBody: first.textBody,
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
