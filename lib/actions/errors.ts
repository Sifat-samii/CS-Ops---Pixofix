import { AuthorizationError } from "../auth/guards";

const SENSITIVE_ERROR_PATTERN =
  /(?:prisma|postgres|database|sql|connection|credential|secret|token|environment variable|https?:\/\/|\b[A-Z][A-Z0-9_]{2,}\b)/iu;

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
  if (!message || SENSITIVE_ERROR_PATTERN.test(message)) {
    return fallback;
  }
  return message;
}
