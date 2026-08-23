import { describe, expect, it } from "vitest";

import { mapAiCategoryToTicketCategory } from "../../lib/tickets/domain/ai-category-map";

describe("mapAiCategoryToTicketCategory", () => {
  it("maps revision-like AI labels", () => {
    expect(mapAiCategoryToTicketCategory("Retouching Error")).toBe("REVISION");
    expect(mapAiCategoryToTicketCategory("NEW_ORDER")).toBe("NEW_ORDER");
  });

  it("returns null for unknown labels", () => {
    expect(mapAiCategoryToTicketCategory("Unknown")).toBeNull();
  });
});
