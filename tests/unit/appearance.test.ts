import { describe, expect, it } from "vitest";

import {
  isAppearance,
  THEME_BOOTSTRAP_SCRIPT,
  THEME_STORAGE_KEY,
  toggleAppearance,
} from "../../lib/theme/appearance";

describe("appearance theme helpers", () => {
  it("accepts only dark and light values", () => {
    expect(isAppearance("dark")).toBe(true);
    expect(isAppearance("light")).toBe(true);
    expect(isAppearance("system")).toBe(false);
    expect(isAppearance(null)).toBe(false);
  });

  it("toggles between dark and light", () => {
    expect(toggleAppearance("dark")).toBe("light");
    expect(toggleAppearance("light")).toBe("dark");
  });

  it("bootstraps from the same storage key the runtime uses", () => {
    expect(THEME_BOOTSTRAP_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_BOOTSTRAP_SCRIPT).toContain("dataset.theme");
  });
});
