import { describe, expect, it } from "vitest";

import { requestPublicOrigin } from "../../lib/auth/request-origin";

describe("requestPublicOrigin", () => {
  it("uses the Host header so LAN IP browsing is not rewritten to localhost", () => {
    expect(
      requestPublicOrigin({
        host: "192.168.1.50:3002",
        fallbackOrigin: "http://localhost:3002",
      }),
    ).toBe("http://192.168.1.50:3002");
  });

  it("prefers the first forwarded host and proto", () => {
    expect(
      requestPublicOrigin({
        host: "127.0.0.1:3000",
        forwardedHost: "csops.example.com, 127.0.0.1:3000",
        forwardedProto: "https, http",
        fallbackOrigin: "http://127.0.0.1:3000",
      }),
    ).toBe("https://csops.example.com");
  });

  it("falls back to the request origin when no host header is present", () => {
    expect(
      requestPublicOrigin({
        fallbackOrigin: "http://localhost:3002",
      }),
    ).toBe("http://localhost:3002");
  });
});
