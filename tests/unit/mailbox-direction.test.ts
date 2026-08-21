import { describe, expect, it } from "vitest";

import { isMailboxOutbound } from "../../lib/tickets/domain/mailbox-direction";

describe("isMailboxOutbound", () => {
  it("treats the mailbox address as outbound regardless of case and surrounding space", () => {
    expect(
      isMailboxOutbound("Support@pixofix.test", "support@pixofix.test"),
    ).toBe(true);
    expect(
      isMailboxOutbound("  support@pixofix.test  ", "support@pixofix.test"),
    ).toBe(true);
  });

  it("does not treat a customer sender as mailbox-authored", () => {
    expect(isMailboxOutbound("ada@client.com", "support@pixofix.test")).toBe(
      false,
    );
  });
});
