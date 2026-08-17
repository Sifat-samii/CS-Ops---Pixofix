import { describe, expect, it } from "vitest";

import { resolveAllowedDevOrigins } from "../../lib/dev-origins";

describe("resolveAllowedDevOrigins", () => {
  it("allows typical office LAN addresses without extra config", () => {
    const origins = resolveAllowedDevOrigins(undefined);

    expect(origins).toContain("192.168.*.*");
    expect(origins).toContain("10.*.*.*");
    expect(origins).toContain("172.16.*.*");
    expect(origins).toContain("172.31.*.*");
    expect(origins).toContain("127.0.0.1");
  });

  it("adds extra hosts from ALLOWED_DEV_ORIGINS, including full URLs", () => {
    const origins = resolveAllowedDevOrigins(
      "http://192.168.1.50:3002, csops.office.local",
    );

    expect(origins).toContain("192.168.1.50");
    expect(origins).toContain("csops.office.local");
  });

  it("ignores blank extra values and does not duplicate patterns", () => {
    const origins = resolveAllowedDevOrigins("  ,192.168.*.* , ");

    expect(origins.filter((origin) => origin === "192.168.*.*")).toHaveLength(1);
  });
});
