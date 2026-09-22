import { describe, expect, it } from "vitest";

import { ticketAttachmentUrl } from "../../lib/tickets/domain/attachments";

describe("ticketAttachmentUrl", () => {
  it("builds the authenticated ticket attachment path", () => {
    expect(ticketAttachmentUrl("att_1")).toBe("/api/tickets/attachments/att_1");
    expect(ticketAttachmentUrl("att_1", true)).toBe(
      "/api/tickets/attachments/att_1?download=1",
    );
  });
});
