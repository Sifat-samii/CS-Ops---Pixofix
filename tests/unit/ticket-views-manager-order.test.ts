import { describe, expect, it } from "vitest";

import { reconcileCustomViewOrder } from "../../app/components/ticket-views-manager-order";

describe("ticket views manager order", () => {
  it("keeps user order for surviving ids and appends newly added ids", () => {
    const next = reconcileCustomViewOrder({
      currentOrder: ["c", "a", "b"],
      serverIds: ["a", "b", "c", "d", "e"],
    });

    expect(next).toEqual(["c", "a", "b", "d", "e"]);
  });

  it("drops deleted ids while keeping remaining order", () => {
    const next = reconcileCustomViewOrder({
      currentOrder: ["c", "x", "a", "z"],
      serverIds: ["a", "b", "c"],
    });

    expect(next).toEqual(["c", "a", "b"]);
  });
});
