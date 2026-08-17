export function requestPublicOrigin(input: {
  host?: string | null;
  forwardedHost?: string | null;
  forwardedProto?: string | null;
  fallbackOrigin: string;
}): string {
  const host = firstHeaderValue(input.forwardedHost) ?? firstHeaderValue(input.host);
  if (!host) {
    return input.fallbackOrigin;
  }
  const fallbackProtocol = protocolFromOrigin(input.fallbackOrigin);
  const proto = firstHeaderValue(input.forwardedProto) ?? fallbackProtocol;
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
