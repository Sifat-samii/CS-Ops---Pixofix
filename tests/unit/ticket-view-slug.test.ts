import { describe, expect, it } from "vitest";

import { slugFromViewName } from "../../lib/tickets/domain/views";

describe("slugFromViewName", () => {
  it("builds a lowercase hyphenated URL from the view name", () => {
    expect(slugFromViewName("VIP Followups")).toBe("vip-followups");
    expect(slugFromViewName("  E2E Team Due Soon  ")).toBe("e2e-team-due-soon");
  });

  it("collapses punctuation and repeated separators", () => {
    expect(slugFromViewName("VIP---Followups!!")).toBe("vip-followups");
    expect(slugFromViewName("Due soon?")).toBe("due-soon");
  });

  it("returns empty when the name has no letters or numbers", () => {
    expect(slugFromViewName("!!!")).toBe("");
    expect(slugFromViewName("   ")).toBe("");
  });
});
