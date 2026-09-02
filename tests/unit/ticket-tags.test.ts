import { describe, expect, it } from "vitest";

import { parseTicketTags } from "../../lib/tickets/domain/tags";

describe("parseTicketTags", () => {
  it("parses comma-separated tags with trim, lowercase, and dedupe", () => {
    expect(
      parseTicketTags(" Billing, billing, Client-Reply  , SLA_breach ,"),
    ).toEqual(["billing", "client-reply", "sla_breach"]);
  });

  it("drops empty comma segments", () => {
    expect(parseTicketTags(" , , urgent, , ")).toEqual(["urgent"]);
  });

  it("rejects more than twenty tags", () => {
    const source = Array.from({ length: 21 }, (_, index) => `tag-${index + 1}`)
      .join(",");
    expect(() => parseTicketTags(source)).toThrow("Use no more than 20 tags.");
  });

  it("rejects tags longer than thirty-two characters", () => {
    expect(() => parseTicketTags("a".repeat(33))).toThrow(
      "Each tag must be 32 characters or fewer.",
    );
  });
});
