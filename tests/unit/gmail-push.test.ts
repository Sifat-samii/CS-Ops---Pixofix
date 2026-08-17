import { describe, expect, it } from "vitest";

import {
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
