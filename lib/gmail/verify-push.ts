import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { OAuth2Client } from "google-auth-library";

export type PushSignatureVerifier = (
  token: string,
  audience: string,
) => Promise<boolean>;

function bearerToken(header?: string): string {
  if (!header?.startsWith("Bearer ")) {
    return "";
  }
  return header.slice(7);
}

export async function verifyGoogleOidcSignature(
  token: string,
  audience: string,
): Promise<boolean> {
  try {
    const client = new OAuth2Client();
    await client.verifyIdToken({ idToken: token, audience });
    return true;
  } catch {
    return false;
  }
}

export async function authenticateGmailPush(input: {
  authorizationHeader?: string;
  expectedAudience: string;
  expectedIssuer?: string;
  now?: number;
  verifySignature?: PushSignatureVerifier;
}): Promise<{ ok: true; subject: string } | { ok: false; reason: string }> {
  const token = bearerToken(input.authorizationHeader);
  if (!token) {
    return { ok: false, reason: "missing_bearer" };
  }
  const verifySignature =
    input.verifySignature ?? verifyGoogleOidcSignature;
  if (!(await verifySignature(token, input.expectedAudience))) {
    return { ok: false, reason: "invalid_signature" };
  }
  return verifyPubSubOidc(input);
}

export function verifyPubSubOidc(input: {
  authorizationHeader?: string;
  expectedAudience: string;
  expectedIssuer?: string;
  now?: number;
}): { ok: true; subject: string } | { ok: false; reason: string } {
  const header = input.authorizationHeader ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    return { ok: false, reason: "missing_bearer" };
  }

  const parts = token.split(".");
  if (parts.length !== 3) {
    return { ok: false, reason: "malformed_jwt" };
  }

  const payload = decodeJwtPayload(parts[1] ?? "");
  if (!payload) {
    return { ok: false, reason: "invalid_payload" };
  }

  const issuer = input.expectedIssuer ?? "https://accounts.google.com";
  if (payload.iss !== issuer && payload.iss !== "accounts.google.com") {
    return { ok: false, reason: "invalid_issuer" };
  }
  if (payload.aud !== input.expectedAudience) {
    return { ok: false, reason: "invalid_audience" };
  }
  const now = input.now ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp === "number" && payload.exp <= now) {
    return { ok: false, reason: "expired" };
  }
  if (typeof payload.sub !== "string" || payload.sub.length === 0) {
    return { ok: false, reason: "missing_subject" };
  }
  return { ok: true, subject: payload.sub };
}

export function decodePubSubData(data: string): {
  emailAddress?: string;
  historyId?: string;
} {
  try {
    return JSON.parse(Buffer.from(data, "base64").toString("utf8")) as {
      emailAddress?: string;
      historyId?: string;
    };
  } catch {
    return {};
  }
}

export function signedJobKey(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function decodeJwtPayload(part: string): Record<string, unknown> | null {
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<
      string,
      unknown
    >;
  } catch {
    return null;
  }
}
