import { describe, expect, it } from "vitest";

import {
  authenticateGmailPush,
  decodePubSubData,
  verifyPubSubOidc,
} from "../../lib/gmail/verify-push";

function jwt(payload: Record<string, unknown>) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `Bearer aaa.${encoded}.sig`;
}

describe("Gmail Pub/Sub verification", () => {
  it("accepts a current Google OIDC token for the configured audience", () => {
    const result = verifyPubSubOidc({
      authorizationHeader: jwt({
        iss: "https://accounts.google.com",
        aud: "https://csops.example/api/webhooks/gmail",
        sub: "pubsub@system.gserviceaccount.com",
        exp: Math.floor(Date.now() / 1000) + 60,
      }),
      expectedAudience: "https://csops.example/api/webhooks/gmail",
    });
    expect(result).toEqual({
      ok: true,
      subject: "pubsub@system.gserviceaccount.com",
    });
  });

  it("rejects missing, expired, or wrong-audience tokens", () => {
    expect(
      verifyPubSubOidc({
        expectedAudience: "https://csops.example/api/webhooks/gmail",
      }).ok,
    ).toBe(false);
    expect(
      verifyPubSubOidc({
        authorizationHeader: jwt({
          iss: "https://accounts.google.com",
          aud: "https://other.example",
          sub: "pubsub@system.gserviceaccount.com",
          exp: Math.floor(Date.now() / 1000) + 60,
        }),
        expectedAudience: "https://csops.example/api/webhooks/gmail",
      }).ok,
    ).toBe(false);
  });

  it("rejects a push token when the signature verifier fails", async () => {
    const result = await authenticateGmailPush({
      authorizationHeader: jwt({
        iss: "https://accounts.google.com",
        aud: "https://csops.example/api/webhooks/gmail",
        sub: "pubsub@system.gserviceaccount.com",
        exp: Math.floor(Date.now() / 1000) + 60,
      }),
      expectedAudience: "https://csops.example/api/webhooks/gmail",
      verifyToken: async () => null,
    });
    expect(result).toEqual({ ok: false, reason: "invalid_signature" });
  });

  it("accepts a push token when the signature verifier and claims pass", async () => {
    const result = await authenticateGmailPush({
      authorizationHeader: jwt({
        iss: "https://accounts.google.com",
        aud: "https://csops.example/api/webhooks/gmail",
        sub: "pubsub@system.gserviceaccount.com",
        exp: Math.floor(Date.now() / 1000) + 60,
      }),
      expectedAudience: "https://csops.example/api/webhooks/gmail",
      expectedServiceAccountEmail: "push@project.iam.gserviceaccount.com",
      verifyToken: async () => ({
        iss: "https://accounts.google.com",
        aud: "https://csops.example/api/webhooks/gmail",
        sub: "service-account-subject",
        exp: Math.floor(Date.now() / 1000) + 60,
        email: "push@project.iam.gserviceaccount.com",
        email_verified: true,
      }),
    });
    expect(result).toEqual({
      ok: true,
      subject: "service-account-subject",
      email: "push@project.iam.gserviceaccount.com",
    });
  });

  it("rejects a valid token issued for a different push service account", async () => {
    const result = await authenticateGmailPush({
      authorizationHeader: "Bearer signed-token",
      expectedAudience: "https://csops.example/api/webhooks/gmail",
      expectedServiceAccountEmail: "expected@project.iam.gserviceaccount.com",
      verifyToken: async () => ({
        iss: "https://accounts.google.com",
        aud: "https://csops.example/api/webhooks/gmail",
        sub: "service-account-subject",
        exp: Math.floor(Date.now() / 1000) + 60,
        email: "other@project.iam.gserviceaccount.com",
        email_verified: true,
      }),
    });
    expect(result).toEqual({ ok: false, reason: "invalid_email" });
  });

  it("decodes the Gmail history notification payload", () => {
    expect(
      decodePubSubData(
        Buffer.from(
          JSON.stringify({
            emailAddress: "support@pixofix.test",
            historyId: "123",
          }),
        ).toString("base64"),
      ),
    ).toEqual({
      emailAddress: "support@pixofix.test",
      historyId: "123",
    });
  });
});
