import { describe, expect, it } from "vitest";

import { shiftWindow } from "../../lib/attendance/domain/clock";
import { parseDateKey } from "../../lib/hr/calendar";
import {
  assignedShiftCoversNow,
  PRESENCE_LABELS,
  PRESENCE_TONE,
  resolvePresenceIndicator,
  rosterChipShowsLivePresence,
  resolveAdminPresenceIndicator,
} from "../../lib/presence/domain/indicator";

const monday = parseDateKey("2026-08-17");
const morning = { workDate: monday, startTime: "07:00", endTime: "15:00" };
const night = { workDate: monday, startTime: "23:00", endTime: "07:00" };
const midMorning = new Date("2026-08-17T04:00:00.000Z");
const beforeMorning = new Date("2026-08-17T00:59:00.000Z");
const morningEnd = new Date("2026-08-17T09:00:00.000Z");
const overnight = new Date("2026-08-17T19:00:00.000Z");

describe("resolvePresenceIndicator", () => {
  it("shows Online, Busy, or On Break from the open availability interval while signed in", () => {
    expect(
      resolvePresenceIndicator({
        openAvailability: "ONLINE",
        assignedShiftRunning: true,
        onApprovedLeave: false,
        signedOff: false,
        hasActiveSession: true,
      }),
    ).toBe("ONLINE");
    expect(
      resolvePresenceIndicator({
        openAvailability: "BUSY",
        assignedShiftRunning: true,
        onApprovedLeave: false,
        signedOff: false,
        hasActiveSession: true,
      }),
    ).toBe("BUSY");
    expect(
      resolvePresenceIndicator({
        openAvailability: "ON_BREAK",
        assignedShiftRunning: true,
        onApprovedLeave: false,
        signedOff: false,
        hasActiveSession: true,
      }),
    ).toBe("ON_BREAK");
  });

  it("shows Absent only while the assigned shift is running and they have not clocked in", () => {
    expect(
      resolvePresenceIndicator({
        openAvailability: null,
        assignedShiftRunning: true,
        onApprovedLeave: false,
        signedOff: false,
        hasActiveSession: true,
      }),
    ).toBe("ABSENT");
  });

  it("shows a signed-in executive as blue Idle while off shift", () => {
    expect(
      resolvePresenceIndicator({
        openAvailability: null,
        assignedShiftRunning: false,
        onApprovedLeave: false,
        signedOff: false,
        hasActiveSession: true,
      }),
    ).toBe("IDLE");
  });

  it("keeps Online after the shift only while overtime for that shift is running", () => {
    expect(
      resolvePresenceIndicator({
        openAvailability: "ONLINE",
        assignedShiftRunning: false,
        onApprovedLeave: false,
        signedOff: false,
        hasActiveSession: true,
        overtimeRunning: true,
      }),
    ).toBe("ONLINE");
    expect(
      resolvePresenceIndicator({
        openAvailability: "ONLINE",
        assignedShiftRunning: false,
        onApprovedLeave: false,
        signedOff: false,
        hasActiveSession: true,
        overtimeRunning: false,
      }),
    ).toBe("IDLE");
  });

  it("hides the icon when they are not logged in, and on approved leave", () => {
    expect(
      resolvePresenceIndicator({
        openAvailability: "ONLINE",
        assignedShiftRunning: true,
        onApprovedLeave: false,
        signedOff: false,
        clockedIn: true,
      }),
    ).toBeNull();
    expect(
      resolvePresenceIndicator({
        openAvailability: null,
        assignedShiftRunning: true,
        onApprovedLeave: true,
        signedOff: false,
        hasActiveSession: true,
      }),
    ).toBeNull();
  });

  it("shows Idle after sign-off while they remain logged in during the shift", () => {
    expect(
      resolvePresenceIndicator({
        openAvailability: null,
        assignedShiftRunning: true,
        onApprovedLeave: false,
        signedOff: true,
        hasActiveSession: true,
      }),
    ).toBe("IDLE");
  });

  it("keeps a clocked-in executive Online if the availability interval is missing", () => {
    expect(
      resolvePresenceIndicator({
        openAvailability: null,
        assignedShiftRunning: true,
        onApprovedLeave: false,
        signedOff: false,
        clockedIn: true,
        hasActiveSession: true,
      }),
    ).toBe("ONLINE");
  });

  it("labels each live state for the UI", () => {
    expect(PRESENCE_LABELS.ONLINE).toBe("Online");
    expect(PRESENCE_LABELS.BUSY).toBe("Busy");
    expect(PRESENCE_LABELS.ON_BREAK).toBe("On Break");
    expect(PRESENCE_LABELS.ABSENT).toBe("Absent");
    expect(PRESENCE_LABELS.IDLE).toBe("Idle");
  });

  it("maps Online to green, Busy to yellow, On Break to grey, Absent to red", () => {
    expect(PRESENCE_TONE.ONLINE).toBe("bg-success");
    expect(PRESENCE_TONE.BUSY).toBe("bg-warning");
    expect(PRESENCE_TONE.ON_BREAK).toBe("bg-muted");
    expect(PRESENCE_TONE.ABSENT).toBe("bg-danger");
    expect(PRESENCE_TONE.IDLE).toBe("bg-accent");
  });
});

describe("resolveAdminPresenceIndicator", () => {
  it("shows Online only while the Admin has an active session", () => {
    expect(resolveAdminPresenceIndicator(true)).toBe("ONLINE");
    expect(resolveAdminPresenceIndicator(false)).toBeNull();
  });
});

describe("rosterChipShowsLivePresence", () => {
  const friday = parseDateKey("2026-08-21");
  const saturday = parseDateKey("2026-08-22");
  const saturdayBeforeDawn = new Date("2026-08-21T23:48:00.000Z");

  it("hides live status on next-week assignment chips", () => {
    expect(
      rosterChipShowsLivePresence({
        view: "next",
        workDate: saturday,
        startTime: "23:00",
        endTime: "07:00",
        now: saturdayBeforeDawn,
      }),
    ).toBe(false);
  });

  it("shows live status on the People rail and on the running this-week slot only", () => {
    expect(
      rosterChipShowsLivePresence({
        view: "current",
        now: saturdayBeforeDawn,
      }),
    ).toBe(true);
    expect(
      rosterChipShowsLivePresence({
        view: "current",
        workDate: friday,
        startTime: "23:00",
        endTime: "07:00",
        now: saturdayBeforeDawn,
      }),
    ).toBe(true);
    expect(
      rosterChipShowsLivePresence({
        view: "current",
        workDate: saturday,
        startTime: "23:00",
        endTime: "07:00",
        now: saturdayBeforeDawn,
      }),
    ).toBe(false);
    expect(
      rosterChipShowsLivePresence({
        view: "current",
        workDate: saturday,
        startTime: "07:00",
        endTime: "15:00",
        now: saturdayBeforeDawn,
      }),
    ).toBe(false);
  });
});

describe("assignedShiftCoversNow", () => {
  it("uses start-inclusive, end-exclusive windows like the roster Now badge", () => {
    expect(assignedShiftCoversNow([morning], midMorning)).toBe(true);
    expect(assignedShiftCoversNow([morning], beforeMorning)).toBe(false);
    expect(assignedShiftCoversNow([morning], morningEnd)).toBe(false);
    expect(shiftWindow(monday, "07:00", "15:00").end.toISOString()).toBe(
      morningEnd.toISOString(),
    );
  });

  it("keeps overnight Night running into the next calendar morning", () => {
    expect(assignedShiftCoversNow([night], overnight)).toBe(true);
    expect(assignedShiftCoversNow([night], midMorning)).toBe(false);
  });

  it("ignores closed holiday slots", () => {
    expect(
      assignedShiftCoversNow([{ ...morning, closed: true }], midMorning),
    ).toBe(false);
  });
});
