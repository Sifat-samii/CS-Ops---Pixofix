import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { OAuth2Client } from "google-auth-library";

export type PushTokenVerifier = (
  token: string,
  audience: string,
) => Promise<Record<string, unknown> | null>;

function bearerToken(header?: string): string {
  if (!header?.startsWith("Bearer ")) {
    return "";
  }
  return header.slice(7);
}

export async function verifyGoogleOidcToken(
  token: string,
  audience: string,
): Promise<Record<string, unknown> | null> {
  try {
    const client = new OAuth2Client();
    const ticket = await client.verifyIdToken({ idToken: token, audience });
    const payload = ticket.getPayload();
    return payload
      ? {
          iss: payload.iss,
          aud: payload.aud,
          sub: payload.sub,
          exp: payload.exp,
          email: payload.email,
          email_verified: payload.email_verified,
        }
      : null;
  } catch {
    return null;
  }
}

export async function authenticateGmailPush(input: {
  authorizationHeader?: string;
  expectedAudience: string;
  expectedIssuer?: string;
  expectedServiceAccountEmail?: string;
  now?: number;
  verifyToken?: PushTokenVerifier;
}): Promise<
  | { ok: true; subject: string; email: string }
  | { ok: false; reason: string }
> {
  const token = bearerToken(input.authorizationHeader);
  if (!token) {
    return { ok: false, reason: "missing_bearer" };
  }
  const verifyToken = input.verifyToken ?? verifyGoogleOidcToken;
  const payload = await verifyToken(token, input.expectedAudience);
  if (!payload) {
    return { ok: false, reason: "invalid_signature" };
  }
  return verifyVerifiedClaims(payload, input);
}

function verifyVerifiedClaims(
  payload: Record<string, unknown>,
  input: {
    expectedAudience: string;
    expectedIssuer?: string;
    expectedServiceAccountEmail?: string;
    now?: number;
  },
):
  | { ok: true; subject: string; email: string }
  | { ok: false; reason: string } {
  const issuer = input.expectedIssuer ?? "https://accounts.google.com";
  if (payload.iss !== issuer && payload.iss !== "accounts.google.com") {
    return { ok: false, reason: "invalid_issuer" };
  }
  if (payload.aud !== input.expectedAudience) {
    return { ok: false, reason: "invalid_audience" };
  }
  const now = input.now ?? Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= now) {
    return { ok: false, reason: "expired" };
  }
  if (typeof payload.sub !== "string" || payload.sub.length === 0) {
    return { ok: false, reason: "missing_subject" };
  }
  if (payload.email_verified !== true) {
    return { ok: false, reason: "unverified_email" };
  }
  if (typeof payload.email !== "string" || payload.email.length === 0) {
    return { ok: false, reason: "missing_email" };
  }
  const expectedEmail = input.expectedServiceAccountEmail?.trim().toLowerCase();
  if (expectedEmail && payload.email.toLowerCase() !== expectedEmail) {
    return { ok: false, reason: "invalid_email" };
  }
  return { ok: true, subject: payload.sub, email: payload.email };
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
    const parsed = JSON.parse(
      Buffer.from(data, "base64").toString("utf8"),
    ) as Record<string, unknown>;
    return {
      emailAddress:
        typeof parsed.emailAddress === "string"
          ? parsed.emailAddress.trim().toLowerCase()
          : undefined,
      historyId:
        typeof parsed.historyId === "string" ? parsed.historyId : undefined,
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
