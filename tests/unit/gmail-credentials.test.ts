import { afterEach, describe, expect, it } from "vitest";

import { gmailCredentialsForAddress } from "../../lib/gmail/credentials";

const BASE_ENV = {
  GMAIL_OAUTH_CLIENT_ID: "client-id",
  GMAIL_OAUTH_CLIENT_SECRET: "client-secret",
  GMAIL_PUBSUB_TOPIC: "projects/p/topics/gmail-push",
  GMAIL_CLIENT_MAIL_REFRESH_TOKEN: "refresh-client",
  GMAIL_PORTAL_MAIL_REFRESH_TOKEN: "refresh-portal",
};

describe("gmailCredentialsForAddress", () => {
  afterEach(() => {
    for (const key of Object.keys(BASE_ENV)) {
      delete process.env[key];
    }
    delete process.env.GMAIL_CLIENT_MAIL_ADDRESS;
    delete process.env.GMAIL_PORTAL_MAIL_ADDRESS;
  });

  it("returns null when OAuth env is missing", () => {
    expect(
      gmailCredentialsForAddress("support@pixofix.com", {}),
    ).toBeNull();
  });

  it("maps Client mail and Portal mail to their refresh tokens", () => {
    const client = gmailCredentialsForAddress(
      "Support@pixofix.com",
      BASE_ENV,
    );
    expect(client).toEqual({
      clientId: "client-id",
      clientSecret: "client-secret",
      refreshToken: "refresh-client",
      topicName: "projects/p/topics/gmail-push",
    });

    const portal = gmailCredentialsForAddress(
      "orderdatadesh@gmail.com",
      BASE_ENV,
    );
    expect(portal?.refreshToken).toBe("refresh-portal");
    expect(
      gmailCredentialsForAddress("cs.datadesh@gmail.com", BASE_ENV)
        ?.refreshToken,
    ).toBe("refresh-portal");
  });

  it("does not use production tokens for test mailbox addresses", () => {
    expect(
      gmailCredentialsForAddress("support@pixofix.test", BASE_ENV),
    ).toBeNull();
    expect(
      gmailCredentialsForAddress("orderdata@pixofix.test", BASE_ENV),
    ).toBeNull();
  });

  it("honors address overrides from env", () => {
    const creds = gmailCredentialsForAddress("support@pixofix.test", {
      ...BASE_ENV,
      GMAIL_CLIENT_MAIL_ADDRESS: "support@pixofix.test",
    });
    expect(creds?.refreshToken).toBe("refresh-client");
  });
});
