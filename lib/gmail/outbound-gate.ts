/**
 * Master switch for every email this app could hand to Gmail. Default OFF.
 * Only the exact value `true` turns it on, so a typo, an empty value, or a
 * missing variable keeps outbound mail blocked.
 */
export const OUTBOUND_EMAIL_ENV = "OUTBOUND_EMAIL_ENABLED";

export const OUTBOUND_EMAIL_DISABLED_MESSAGE =
  "Outbound email is off. Nothing was sent to Gmail.";

export class OutboundEmailDisabledError extends Error {
  constructor() {
    super(OUTBOUND_EMAIL_DISABLED_MESSAGE);
    this.name = "OutboundEmailDisabledError";
  }
}

export function isOutboundEmailEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env[OUTBOUND_EMAIL_ENV]?.trim() === "true";
}

export function assertOutboundEmailEnabled(
  env: Record<string, string | undefined> = process.env,
): void {
  if (!isOutboundEmailEnabled(env)) {
    throw new OutboundEmailDisabledError();
  }
}
