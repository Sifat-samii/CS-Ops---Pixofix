import { z } from "zod";

import { TICKET_PRIORITIES } from "../tickets/domain/priority";

export const aiInsightSchema = z
  .object({
    category: z.string().min(1).max(64),
    priority: z.enum(TICKET_PRIORITIES),
    sentiment: z.enum(["negative", "neutral", "positive"]),
    summary: z.string().min(1).max(1000),
    suggestedReply: z.string().min(1).max(4000),
    confidence: z.number().min(0).max(1),
  })
  .strict();

export type AiInsightResult = z.infer<typeof aiInsightSchema>;

export interface AiProvider {
  analyze(input: {
    subject: string;
    textBody: string;
  }): Promise<AiInsightResult>;
}
