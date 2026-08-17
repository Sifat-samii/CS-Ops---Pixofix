import { OllamaProvider } from "./ollama";
import type { AiProvider } from "./schema";

export function getAiProvider(): AiProvider {
  return new OllamaProvider();
}
