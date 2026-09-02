import { describe, expect, it } from "vitest";

import {
  isSidebarMode,
  SIDEBAR_BOOTSTRAP_SCRIPT,
  SIDEBAR_HINT_GAP_PX,
  SIDEBAR_STORAGE_KEY,
  sidebarHintPosition,
  toggleSidebarMode,
} from "../../lib/theme/sidebar";

describe("sidebar collapse helpers", () => {
  it("accepts only expanded and collapsed values", () => {
    expect(isSidebarMode("expanded")).toBe(true);
    expect(isSidebarMode("collapsed")).toBe(true);
    expect(isSidebarMode("auto")).toBe(false);
    expect(isSidebarMode(null)).toBe(false);
  });

  it("toggles between expanded and collapsed", () => {
    expect(toggleSidebarMode("expanded")).toBe("collapsed");
    expect(toggleSidebarMode("collapsed")).toBe("expanded");
  });

  it("bootstraps from the same storage key the runtime uses", () => {
    expect(SIDEBAR_BOOTSTRAP_SCRIPT).toContain(SIDEBAR_STORAGE_KEY);
    expect(SIDEBAR_BOOTSTRAP_SCRIPT).toContain("dataset.sidebar");
  });

  it("places hover hints to the right of the trigger, vertically centered", () => {
    expect(
      sidebarHintPosition({ height: 40, left: 12, top: 80, width: 48 }),
    ).toEqual({
      left: 12 + 48 + SIDEBAR_HINT_GAP_PX,
      top: 80 + 20,
    });
  });

  it("keeps hover hints inside the viewport vertically", () => {
    expect(
      sidebarHintPosition(
        { height: 40, left: 12, top: 780, width: 48 },
        { height: 800 },
      ),
    ).toEqual({
      left: 12 + 48 + SIDEBAR_HINT_GAP_PX,
      top: 800 - 16,
    });
  });
});
