import { describe, expect, it } from "vitest";

import {
  customerFirstName,
  renderTemplate,
} from "../../lib/tickets/domain/template-merge";

describe("renderTemplate", () => {
  it("merges ticket merge fields", () => {
    const rendered = renderTemplate(
      "Hi {customerFirstName}, ticket {ticketNumber} for {projectReference} is due {clientDue}.",
      {
        ticketNumber: "PXC-000010",
        customerFirstName: "Ada",
        projectReference: "REF-42",
        clientDue: "Friday",
      },
    );
    expect(rendered).toBe(
      "Hi Ada, ticket PXC-000010 for REF-42 is due Friday.",
    );
  });

  it("derives a first name from customer email when name is missing", () => {
    expect(
      customerFirstName({
        customerName: null,
        customerEmail: "ben.blake@example.com",
      }),
    ).toBe("Ben");
  });
});
