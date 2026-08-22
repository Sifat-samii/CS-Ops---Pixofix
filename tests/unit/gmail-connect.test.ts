import { describe, expect, it } from "vitest";

import { parseGmailAuthPurpose } from "../../lib/gmail/connect";

describe("parseGmailAuthPurpose", () => {
  it("reads client or portal from argv", () => {
    expect(parseGmailAuthPurpose(["node", "gmail-auth.ts", "client"])).toBe(
      "CLIENT",
    );
    expect(parseGmailAuthPurpose(["node", "gmail-auth.ts", "portal"])).toBe(
      "PORTAL",
    );
  });

  it("rejects a missing or unknown mailbox purpose", () => {
    expect(() => parseGmailAuthPurpose(["node", "gmail-auth.ts"])).toThrow(
      /client or portal/i,
    );
    expect(() =>
      parseGmailAuthPurpose(["node", "gmail-auth.ts", "other"]),
    ).toThrow(/client or portal/i);
  });
});
