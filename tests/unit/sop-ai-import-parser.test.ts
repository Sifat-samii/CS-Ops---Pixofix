import { describe, expect, it } from "vitest";

import { parseAiImport } from "../../lib/sop/domain/ai-import-parser";

const fixture = `
**Task Title:** Revision delivery
**Client Name:** Celtic
**Category:** REVISION
**Task Description:** Deliver a revision from the ticket.

SCENARIO: Before delivery
STEP 1
**Step Title:** Verify assets
**Step Description:** Confirm every expected file is present and clean.
**Checkbox Requirement:** I verified the ticket assets.

STEP 2
**Step Title:** Send delivery
**Step Description:** Use Send reply after reviewing the message.
**Checkbox Requirement:** I sent the reviewed delivery reply.

SCENARIO: Close
STEP 1
**Step Title:** Close the ticket
**Step Description:** Set CLOSED when no action remains.
**Checkbox Requirement:** I closed the finished ticket.
`;

describe("SOP AI import parser", () => {
  it("parses task metadata, scenarios, ordered steps, and checkbox gates", () => {
    expect(parseAiImport(fixture)).toEqual({
      title: "Revision delivery",
      clientName: "Celtic",
      category: "REVISION",
      description: "Deliver a revision from the ticket.",
      scenarios: [
        {
          name: "Before delivery",
          steps: [
            {
              title: "Verify assets",
              description: "Confirm every expected file is present and clean.",
              actionItem: "I verified the ticket assets.",
            },
            {
              title: "Send delivery",
              description: "Use Send reply after reviewing the message.",
              actionItem: "I sent the reviewed delivery reply.",
            },
          ],
        },
        {
          name: "Close",
          steps: [
            {
              title: "Close the ticket",
              description: "Set CLOSED when no action remains.",
              actionItem: "I closed the finished ticket.",
            },
          ],
        },
      ],
    });
  });
});
