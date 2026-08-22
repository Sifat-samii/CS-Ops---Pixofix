import { describe, expect, it } from "vitest";

import { workingMinutes } from "../../lib/attendance/domain/clock";
import { netWorkingMinutes } from "../../lib/availability/domain/intervals";
import { sumStatusMinutes } from "../../lib/availability/domain/intervals";

const clockIn = new Date("2026-08-21T01:00:00.000Z");
const signOff = new Date("2026-08-21T09:00:00.000Z");

describe("availability interval sums", () => {
  it("sums closed On Break intervals clipped to the clock window", () => {
    expect(
      sumStatusMinutes(
        [
          {
            status: "ON_BREAK",
            startedAt: new Date("2026-08-21T04:00:00.000Z"),
            endedAt: new Date("2026-08-21T04:30:00.000Z"),
          },
          {
            status: "BUSY",
            startedAt: new Date("2026-08-21T05:00:00.000Z"),
            endedAt: new Date("2026-08-21T06:00:00.000Z"),
          },
        ],
        "ON_BREAK",
        clockIn,
        signOff,
      ),
    ).toBe(30);
  });

  it("includes a still-open break through now", () => {
    expect(
      sumStatusMinutes(
        [
          {
            status: "ON_BREAK",
            startedAt: new Date("2026-08-21T08:00:00.000Z"),
            endedAt: null,
          },
        ],
        "ON_BREAK",
        clockIn,
        new Date("2026-08-21T08:20:00.000Z"),
      ),
    ).toBe(20);
  });

  it("does not deduct Busy from working time", () => {
    const elapsed = workingMinutes(clockIn, signOff);
    const busy = sumStatusMinutes(
      [
        {
          status: "BUSY",
          startedAt: new Date("2026-08-21T03:00:00.000Z"),
          endedAt: new Date("2026-08-21T04:00:00.000Z"),
        },
      ],
      "BUSY",
      clockIn,
      signOff,
    );
    expect(elapsed).toBe(480);
    expect(busy).toBe(60);
    expect(netWorkingMinutes(elapsed, 0)).toBe(480);
  });

  it("subtracts break from working time and floors at zero", () => {
    expect(netWorkingMinutes(480, 30)).toBe(450);
    expect(netWorkingMinutes(20, 45)).toBe(0);
  });
});
