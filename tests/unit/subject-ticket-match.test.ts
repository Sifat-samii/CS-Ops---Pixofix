import { describe, expect, it } from "vitest";

import { parseTicketNumberFromSubject } from "../../lib/tickets/domain/subject-ticket-match";

describe("parseTicketNumberFromSubject", () => {
  it("matches bracketed ticket numbers with hash", () => {
    expect(parseTicketNumberFromSubject("Re: [#PXC-000042] color fix")).toBe(
      "PXC-000042",
    );
  });

  it("matches bracketed ticket numbers without hash", () => {
    expect(parseTicketNumberFromSubject("Update [PXC-000042]")).toBe(
      "PXC-000042",
    );
  });

  it("matches bare ticket numbers", () => {
    expect(parseTicketNumberFromSubject("Follow up on PXC-001042 please")).toBe(
      "PXC-001042",
    );
  });

  it("returns null when no ticket number is present", () => {
    expect(parseTicketNumberFromSubject("General question")).toBeNull();
  });
});
