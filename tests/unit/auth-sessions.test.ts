import { describe, expect, it } from "vitest";

import {
  AUTH_SESSION_MAX_AGE_SECONDS,
  isAuthSessionActive,
  summarizeAuthSessions,
} from "../../lib/auth/sessions";

describe("auth session summaries", () => {
  const now = new Date("2026-08-17T06:00:00.000Z");

  it("counts only unrevoked sessions that have not expired", () => {
    const summary = summarizeAuthSessions(
      [
        {
          lastActiveAt: new Date("2026-08-17T05:50:00.000Z"),
          expiresAt: new Date("2026-08-17T14:00:00.000Z"),
          revokedAt: null,
        },
        {
          lastActiveAt: new Date("2026-08-16T12:00:00.000Z"),
          expiresAt: new Date("2026-08-17T04:00:00.000Z"),
          revokedAt: null,
        },
        {
          lastActiveAt: new Date("2026-08-17T05:55:00.000Z"),
          expiresAt: new Date("2026-08-17T14:00:00.000Z"),
          revokedAt: new Date("2026-08-17T05:56:00.000Z"),
        },
      ],
      now,
    );

    expect(AUTH_SESSION_MAX_AGE_SECONDS).toBe(8 * 60 * 60);
    expect(summary.activeCount).toBe(1);
    expect(summary.lastActiveAt).toEqual(new Date("2026-08-17T05:55:00.000Z"));
  });

  it("treats a missing session history as idle", () => {
    expect(summarizeAuthSessions([], now)).toEqual({
      activeCount: 0,
      lastActiveAt: null,
    });
    expect(
      isAuthSessionActive(
        {
          expiresAt: new Date("2026-08-17T05:59:00.000Z"),
          revokedAt: null,
        },
        now,
      ),
    ).toBe(false);
  });
});
