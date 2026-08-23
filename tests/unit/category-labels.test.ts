import { describe, expect, it } from "vitest";

import { categoryLabel } from "../../lib/tickets/domain/category-labels";

describe("categoryLabel", () => {
  it("maps internal enums to CS-friendly labels", () => {
    expect(categoryLabel("REVISION")).toBe("Retouching / Revision");
    expect(categoryLabel("NEW_ORDER")).toBe("New order / Delivery");
    expect(categoryLabel("OOO_BOUNCE")).toBe("OOO / Bounce");
  });
});
