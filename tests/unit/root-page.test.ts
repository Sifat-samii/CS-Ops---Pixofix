import { beforeEach, describe, expect, it, vi } from "vitest";

const { redirectMock } = vi.hoisted(() => ({
  redirectMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

describe("root page", () => {
  beforeEach(() => {
    redirectMock.mockClear();
  });

  it("redirects to the login page", async () => {
    const { default: RootPage } = await import("../../app/page");

    RootPage();

    expect(redirectMock).toHaveBeenCalledOnce();
    expect(redirectMock).toHaveBeenCalledWith("/login");
  });
});
