import { AuthorizationError } from "../auth/guards";

const SENSITIVE_WORD_PATTERN =
  /(?:prisma|postgres|database|sql|connection|credential|secret|token|environment variable|https?:\/\/)/iu;

/**
 * Screaming-case runs are env var names, enum members and other internals, never
 * UI copy. This must stay case-sensitive: folded to lower case it matches every
 * ordinary word and would mask all domain messages.
 */
const INTERNAL_IDENTIFIER_PATTERN = /\b[A-Z][A-Z0-9_]{2,}\b/u;

/** Maps expected domain failures to UI text without exposing infrastructure. */
export function actionErrorMessage(
  error: unknown,
  fallback = "The request could not be completed.",
): string {
  if (error instanceof AuthorizationError) {
    return "Your session cannot perform this request.";
  }
  if (!(error instanceof Error)) {
    return fallback;
  }
  const message = error.message.trim();
  if (
    !message ||
    SENSITIVE_WORD_PATTERN.test(message) ||
    INTERNAL_IDENTIFIER_PATTERN.test(message)
  ) {
    return fallback;
  }
  return message;
}
