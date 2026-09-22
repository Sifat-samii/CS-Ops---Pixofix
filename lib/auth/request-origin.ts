export function requestPublicOrigin(input: {
  configuredOrigin?: string | null;
  host?: string | null;
  forwardedHost?: string | null;
  forwardedProto?: string | null;
  fallbackOrigin: string;
}): string {
  // Production has one public origin. Never let proxy-supplied headers choose
  // where an authentication redirect sends the browser.
  if (input.configuredOrigin) {
    const configured = new URL(input.configuredOrigin);
    if (configured.protocol !== "https:" && configured.protocol !== "http:") {
      throw new Error("AUTH_URL must use HTTP or HTTPS");
    }
    return configured.origin;
  }
  const host = firstHeaderValue(input.forwardedHost) ?? firstHeaderValue(input.host);
  if (!host) {
    return input.fallbackOrigin;
  }
  const fallbackProtocol = protocolFromOrigin(input.fallbackOrigin);
  const forwardedProto = firstHeaderValue(input.forwardedProto);
  const proto = forwardedProto === "https" || forwardedProto === "http"
    ? forwardedProto
    : fallbackProtocol;
  return `${proto}://${host}`;
}

function firstHeaderValue(value: string | null | undefined): string | undefined {
  const first = value?.split(",")[0]?.trim();
  return first ? first : undefined;
}

function protocolFromOrigin(origin: string): string {
  try {
    return new URL(origin).protocol.replace(":", "") || "http";
  } catch {
    return "http";
  }
}
