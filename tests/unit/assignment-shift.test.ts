import { describe, expect, it } from "vitest";

import { BASE_SHIFTS } from "../../lib/roster/domain/base-shifts";
import {
  assignmentColumnDroppable,
  assignmentShiftWindows,
  filterAssignmentColumns,
  moveAssignmentCard,
  parseAssignmentDragTicketId,
  parseAssignmentShiftFilter,
  sortAssignmentColumns,
} from "../../lib/tickets/domain/assignment-shift";

const shifts = [...BASE_SHIFTS];

describe("parseAssignmentShiftFilter", () => {
  it("defaults to current when the query is missing or unknown", () => {
    expect(parseAssignmentShiftFilter(undefined)).toBe("current");
    expect(parseAssignmentShiftFilter("")).toBe("current");
    expect(parseAssignmentShiftFilter("tonight")).toBe("current");
  });

  it("accepts the four shift chips", () => {
    expect(parseAssignmentShiftFilter("current")).toBe("current");
    expect(parseAssignmentShiftFilter("Next")).toBe("next");
    expect(parseAssignmentShiftFilter("previous")).toBe("previous");
    expect(parseAssignmentShiftFilter("all")).toBe("all");
  });
});

describe("assignmentShiftWindows", () => {
  it("returns no windows for All so the board does not pin a roster slot", () => {
    expect(
      assignmentShiftWindows(shifts, "all", new Date("2026-08-18T04:00:00.000Z")),
    ).toEqual([]);
  });

  it("pins Morning on a Dhaka weekday late-morning clock", () => {
    const now = new Date("2026-08-18T04:00:00.000Z");
    expect(assignmentShiftWindows(shifts, "current", now)).toEqual([
      {
        shiftId: "shift-morning",
        workDate: new Date("2026-08-18T00:00:00.000Z"),
      },
    ]);
    expect(assignmentShiftWindows(shifts, "next", now)).toEqual([
      {
        shiftId: "shift-evening",
        workDate: new Date("2026-08-18T00:00:00.000Z"),
      },
    ]);
    expect(assignmentShiftWindows(shifts, "previous", now)).toEqual([
      {
        shiftId: "shift-night",
        workDate: new Date("2026-08-17T00:00:00.000Z"),
      },
    ]);
  });

  it("keeps Night on the start date after midnight", () => {
    const now = new Date("2026-08-17T18:30:00.000Z");
    expect(assignmentShiftWindows(shifts, "current", now)).toEqual([
      {
        shiftId: "shift-night",
        workDate: new Date("2026-08-17T00:00:00.000Z"),
      },
    ]);
    expect(assignmentShiftWindows(shifts, "next", now)).toEqual([
      {
        shiftId: "shift-morning",
        workDate: new Date("2026-08-18T00:00:00.000Z"),
      },
    ]);
    expect(assignmentShiftWindows(shifts, "previous", now)).toEqual([
      {
        shiftId: "shift-evening",
        workDate: new Date("2026-08-17T00:00:00.000Z"),
      },
    ]);
  });

  it("includes every overlapping live shift on Current, not only the first", () => {
    const overlapping = [
      { id: "shift-morning", startTime: "07:00", endTime: "15:00" },
      { id: "early-evening", startTime: "13:00", endTime: "21:00" },
      { id: "shift-evening", startTime: "15:00", endTime: "23:00" },
      { id: "late-evening", startTime: "17:00", endTime: "01:00" },
      { id: "shift-night", startTime: "23:00", endTime: "07:00" },
    ];
    const now = new Date("2026-08-31T12:00:00.000Z");
    expect(
      assignmentShiftWindows(overlapping, "current", now).map(
        (window) => window.shiftId,
      ),
    ).toEqual(["early-evening", "shift-evening", "late-evening"]);
    expect(
      assignmentShiftWindows(overlapping, "next", now).map(
        (window) => window.shiftId,
      ),
    ).toEqual(["shift-night"]);
    expect(
      assignmentShiftWindows(overlapping, "previous", now).map(
        (window) => window.shiftId,
      ),
    ).toEqual(["shift-morning"]);
  });

  it("puts extra published shifts on Next during Morning, not only Evening", () => {
    const overlapping = [
      { id: "shift-morning", startTime: "07:00", endTime: "15:00" },
      { id: "early-evening", startTime: "13:00", endTime: "21:00" },
      { id: "shift-evening", startTime: "15:00", endTime: "23:00" },
      { id: "late-evening", startTime: "17:00", endTime: "01:00" },
      { id: "shift-night", startTime: "23:00", endTime: "07:00" },
    ];
    const morning = new Date("2026-08-18T04:00:00.000Z");
    expect(
      assignmentShiftWindows(overlapping, "current", morning).map(
        (window) => window.shiftId,
      ),
    ).toEqual(["shift-morning"]);
    expect(
      assignmentShiftWindows(overlapping, "next", morning).map(
        (window) => window.shiftId,
      ),
    ).toEqual(["early-evening", "shift-evening"]);
  });

  it("puts extra published shifts on Next during Evening before they start", () => {
    const overlapping = [
      { id: "shift-morning", startTime: "07:00", endTime: "15:00" },
      { id: "early-evening", startTime: "13:00", endTime: "21:00" },
      { id: "shift-evening", startTime: "15:00", endTime: "23:00" },
      { id: "late-evening", startTime: "17:00", endTime: "01:00" },
      { id: "shift-night", startTime: "23:00", endTime: "07:00" },
    ];
    const earlyEveningClock = new Date("2026-08-18T10:30:00.000Z");
    expect(
      assignmentShiftWindows(overlapping, "current", earlyEveningClock).map(
        (window) => window.shiftId,
      ),
    ).toEqual(["early-evening", "shift-evening"]);
    expect(
      assignmentShiftWindows(overlapping, "next", earlyEveningClock).map(
        (window) => window.shiftId,
      ),
    ).toEqual(["late-evening", "shift-night"]);
  });
});

describe("filterAssignmentColumns", () => {
  const columns = [
    { userId: "online", status: "ONLINE" },
    { userId: "busy", status: "BUSY" },
    { userId: "offline-rostered", status: "OFFLINE" },
    { userId: "signed-off", status: "OFFLINE" },
  ];

  it("keeps every executive on All, including Offline", () => {
    expect(
      filterAssignmentColumns(columns, {
        filter: "all",
        rosteredUserIds: new Set(["offline-rostered"]),
      }),
    ).toEqual(columns);
  });

  it("keeps rostered people for a shift chip even when they are not Present", () => {
    expect(
      filterAssignmentColumns(columns, {
        filter: "current",
        rosteredUserIds: new Set(["offline-rostered", "busy"]),
      }),
    ).toEqual([
      { userId: "busy", status: "BUSY" },
      { userId: "offline-rostered", status: "OFFLINE" },
    ]);
  });
});

describe("sortAssignmentColumns", () => {
  const startByShiftId = new Map([
    ["shift-morning", "07:00"],
    ["early-evening", "13:00"],
    ["shift-evening", "15:00"],
    ["shift-night", "23:00"],
  ]);

  it("orders executives by roster start time, then name, with unassigned last", () => {
    const columns = [
      { name: "Zed", shiftId: "shift-evening" },
      { name: "Ann", shiftId: null },
      { name: "Bea", shiftId: "shift-morning" },
      { name: "Cy", shiftId: "early-evening" },
      { name: "Al", shiftId: "shift-morning" },
    ];
    expect(
      sortAssignmentColumns(columns, startByShiftId).map((column) => column.name),
    ).toEqual(["Al", "Bea", "Cy", "Zed", "Ann"]);
  });
});

describe("assignmentColumnDroppable", () => {
  it("allows drops onto Present executives: Online, Busy, or On Break", () => {
    expect(assignmentColumnDroppable("ONLINE")).toBe(true);
    expect(assignmentColumnDroppable("BUSY")).toBe(true);
    expect(assignmentColumnDroppable("ON_BREAK")).toBe(true);
    expect(assignmentColumnDroppable("OFFLINE")).toBe(false);
    expect(assignmentColumnDroppable("IDLE")).toBe(false);
    expect(assignmentColumnDroppable("ABSENT")).toBe(false);
    expect(assignmentColumnDroppable("DISABLED")).toBe(false);
  });
});

describe("moveAssignmentCard", () => {
  const card = (id: string) => ({ id, source: null as string | null });
  const board = {
    queue: [card("q1"), card("q2")],
    columns: [
      { userId: "busy", assignedCount: 1, tickets: [card("a1")] },
      { userId: "break", assignedCount: 0, tickets: [] },
    ],
  };

  it("moves a queued ticket onto a column without leaving it in the queue", () => {
    const next = moveAssignmentCard(board, { ticketId: "q1", toUserId: "busy" });
    expect(next.queue.map((ticket) => ticket.id)).toEqual(["q2"]);
    expect(next.columns[0]?.tickets.map((ticket) => ticket.id)).toEqual([
      "a1",
      "q1",
    ]);
    expect(next.columns[0]?.assignedCount).toBe(2);
    expect(next.columns[0]?.tickets.at(-1)?.source).toBe("ADMIN");
  });

  it("reassigns an already assigned ticket to another column", () => {
    const next = moveAssignmentCard(board, { ticketId: "a1", toUserId: "break" });
    expect(next.columns[0]?.tickets).toEqual([]);
    expect(next.columns[0]?.assignedCount).toBe(0);
    expect(next.columns[1]?.tickets.map((ticket) => ticket.id)).toEqual(["a1"]);
    expect(next.columns[1]?.assignedCount).toBe(1);
  });

  it("does not move when the ticket is already on that column", () => {
    expect(moveAssignmentCard(board, { ticketId: "a1", toUserId: "busy" })).toBe(
      board,
    );
  });

  it("returns an assigned ticket to the queue as unassigned", () => {
    const next = moveAssignmentCard(board, { ticketId: "a1", toUserId: null });
    expect(next.columns[0]?.tickets).toEqual([]);
    expect(next.columns[0]?.assignedCount).toBe(0);
    expect(next.queue.map((ticket) => ticket.id)).toEqual(["q1", "q2", "a1"]);
    expect(next.queue.at(-1)?.source).toBeNull();
  });

  it("does not move when the ticket is already in the queue", () => {
    expect(moveAssignmentCard(board, { ticketId: "q1", toUserId: null })).toBe(
      board,
    );
  });
});

describe("parseAssignmentDragTicketId", () => {
  it("prefers the ticket-id type and falls back to text/plain", () => {
    expect(
      parseAssignmentDragTicketId((type) =>
        type === "text/ticket-id" ? "ticket-1" : "S-1",
      ),
    ).toBe("ticket-1");
    expect(parseAssignmentDragTicketId((type) => (type === "text/plain" ? "ticket-2" : ""))).toBe(
      "ticket-2",
    );
    expect(parseAssignmentDragTicketId(() => "  ")).toBe("");
  });
});
