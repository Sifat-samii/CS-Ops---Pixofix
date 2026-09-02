import { describe, expect, it } from "vitest";

import {
  isPlatformNotificationSender,
  senderHost,
} from "../../lib/tickets/domain/platform-senders";

describe("isPlatformNotificationSender", () => {
  it("matches platform hosts and subdomains", () => {
    expect(isPlatformNotificationSender("no-reply@frame.io")).toBe(true);
    expect(isPlatformNotificationSender("alerts@mail.frame.io")).toBe(true);
    expect(isPlatformNotificationSender("notifications@monday.com")).toBe(true);
    expect(isPlatformNotificationSender("noreply@microsoft.com")).toBe(true);
    expect(isPlatformNotificationSender("noreply@dropbox.com")).toBe(true);
    expect(isPlatformNotificationSender("noreply@mail.airtable.com")).toBe(
      true,
    );
    expect(isPlatformNotificationSender("updates@mail.clickup.com")).toBe(true);
    expect(isPlatformNotificationSender("noreply@adobe.com")).toBe(true);
  });

  it("does not treat client or potential-client mailboxes as platforms", () => {
    expect(isPlatformNotificationSender("ada@client.com")).toBe(false);
    expect(isPlatformNotificationSender("ada@outlook.com")).toBe(false);
    expect(isPlatformNotificationSender("ada@gmail.com")).toBe(false);
    expect(isPlatformNotificationSender("ops@studio.onmicrosoft.com")).toBe(
      false,
    );
    expect(senderHost("Ada <ada@Client.COM>")).toBe("client.com");
  });
});
