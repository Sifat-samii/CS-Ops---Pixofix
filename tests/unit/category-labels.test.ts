import { describe, expect, it } from "vitest";

import { typeSelectOptions } from "../../lib/tickets/domain/category";
import { categoryLabel } from "../../lib/tickets/domain/category-labels";

describe("categoryLabel", () => {
  it("maps internal enums to CS-friendly labels", () => {
    expect(categoryLabel("REVISION")).toBe("Revision");
    expect(categoryLabel("NEW_ORDER")).toBe("New order");
    expect(categoryLabel("INTERNAL_COMMUNICATION")).toBe("Internal communication");
    expect(categoryLabel("OOO_BOUNCE")).toBe("OOO / Bounce");
  });
});

describe("typeSelectOptions", () => {
  it("offers operator types without noise categories", () => {
    expect(typeSelectOptions("COMMUNICATION")).toEqual([
      "NEW_ORDER",
      "REVISION",
      "APPROVAL",
      "FEEDBACK",
      "COMMUNICATION",
      "INTERNAL_COMMUNICATION",
    ]);
  });

  it("keeps a machine-set noise type visible on that ticket", () => {
    expect(typeSelectOptions("SYSTEM_NOTIFICATION")).toContain("SYSTEM_NOTIFICATION");
    expect(typeSelectOptions("OOO_BOUNCE")).toContain("OOO_BOUNCE");
  });
});
