const LOOPBACK_DEV_ORIGINS = ["127.0.0.1"] as const;

const PRIVATE_LAN_DEV_ORIGIN_PATTERNS = [
  "10.*.*.*",
  "192.168.*.*",
  ...Array.from({ length: 16 }, (_, index) => `172.${16 + index}.*.*`),
] as const;

export function normalizeDevOriginHost(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  if (trimmed.includes("*")) {
    return trimmed.toLowerCase();
  }
  try {
    const url = trimmed.includes("://")
      ? new URL(trimmed)
      : new URL(`http://${trimmed}`);
    return url.hostname.toLowerCase();
  } catch {
    return trimmed.toLowerCase();
  }
}

export function resolveAllowedDevOrigins(
  extra: string | undefined = process.env.ALLOWED_DEV_ORIGINS,
): string[] {
  const extras = (extra ?? "")
    .split(/[,\s]+/)
    .map((value) => normalizeDevOriginHost(value))
    .filter((value): value is string => Boolean(value));
  return [
    ...new Set([
      ...LOOPBACK_DEV_ORIGINS,
      ...PRIVATE_LAN_DEV_ORIGIN_PATTERNS,
      ...extras,
    ]),
  ];
}
