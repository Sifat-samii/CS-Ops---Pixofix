import { aiInsightSchema, type AiProvider } from "./schema";
import { untrustedEmailPrompt } from "./sanitize";

export class OllamaProvider implements AiProvider {
  constructor(
    private readonly options: {
      baseUrl?: string;
      model?: string;
      fetchImpl?: typeof fetch;
    } = {},
  ) {}

  async analyze(input: { subject: string; textBody: string }) {
    const fetchImpl = this.options.fetchImpl ?? fetch;
    const response = await fetchImpl(
      `${this.options.baseUrl ?? process.env.OLLAMA_URL ?? "http://127.0.0.1:11434"}/api/chat`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: this.options.model ?? process.env.OLLAMA_MODEL ?? "qwen3:8b",
          stream: false,
          options: { temperature: 0 },
          format: {
            type: "object",
            properties: {
              category: { type: "string" },
              priority: {
                type: "string",
                enum: ["CRITICAL", "HIGH", "MEDIUM", "LOW"],
              },
              sentiment: {
                type: "string",
                enum: ["negative", "neutral", "positive"],
              },
              summary: { type: "string" },
              suggestedReply: { type: "string" },
              confidence: { type: "number" },
            },
            required: [
              "category",
              "priority",
              "sentiment",
              "summary",
              "suggestedReply",
              "confidence",
            ],
          },
          messages: [
            {
              role: "user",
              content: untrustedEmailPrompt(input),
            },
          ],
        }),
      },
    );
    if (!response.ok) {
      throw new Error("Ollama is unavailable");
    }
    const payload = (await response.json()) as {
      message?: { content?: string };
    };
    return aiInsightSchema.parse(JSON.parse(payload.message?.content ?? "{}"));
  }
}
