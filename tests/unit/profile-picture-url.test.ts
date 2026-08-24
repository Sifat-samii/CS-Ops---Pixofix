import { describe, expect, it } from "vitest";

import { profilePictureUrl } from "../../lib/profile/domain/avatar-url";

describe("profile picture URL", () => {
  it("targets the requested user", () => {
    expect(profilePictureUrl("user-123")).toBe(
      "/api/profile-picture?userId=user-123",
    );
  });

  it("encodes IDs and includes update versions", () => {
    expect(profilePictureUrl(" user/123 ", 42)).toBe(
      "/api/profile-picture?userId=user%2F123&v=42",
    );
  });

  it("does not request a photo without a user ID", () => {
    expect(profilePictureUrl("  ")).toBe("");
  });
});
