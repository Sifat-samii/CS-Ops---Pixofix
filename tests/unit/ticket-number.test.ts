import { describe, expect, it } from "vitest";

import { formatTicketNumber } from "../../lib/tickets/domain/ticket-number";

describe("ticket numbers", () => {
  it("renders the PXC sequence with six digits", () => {
    expect(formatTicketNumber(1)).toBe("PXC-000001");
    expect(formatTicketNumber(1042)).toBe("PXC-001042");
  });

  it("rejects non-positive sequences", () => {
    expect(() => formatTicketNumber(0)).toThrow(/positive integer/);
    expect(() => formatTicketNumber(1.5)).toThrow(/positive integer/);
  });
});
