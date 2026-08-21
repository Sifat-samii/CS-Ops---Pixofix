import { describe, expect, it } from "vitest";

import { buildClientTimeZoneBoard } from "../../lib/clients/domain/time-zones";

const wednesdayTenAmNewYork = new Date("2026-08-19T14:00:00.000Z");
const wednesdayEightFiftyNineNewYork = new Date("2026-08-19T12:59:00.000Z");
const wednesdayNineAmNewYork = new Date("2026-08-19T13:00:00.000Z");
const wednesdayFivePmNewYork = new Date("2026-08-19T21:00:00.000Z");
const saturdayTenAmNewYork = new Date("2026-08-22T14:00:00.000Z");

describe("client time zone board", () => {
  it("groups EST and EDT USA clients onto the same New York clock", () => {
    const board = buildClientTimeZoneBoard(
      [
        {
          id: "celtic",
          internalName: "Celtic",
          country: "USA",
          timeZone: "EDT",
        },
        {
          id: "fn",
          internalName: "FN",
          country: "USA",
          timeZone: "EST",
        },
      ],
      wednesdayTenAmNewYork,
    );

    expect(board.groups).toHaveLength(1);
    expect(board.groups[0]).toMatchObject({
      key: "America/New_York",
      iana: "America/New_York",
      label: "New York",
      country: "USA",
      status: "open",
      localTime: "10:00:00 AM",
      dayPeriod: "day",
      bangladeshTime: "8:00:00 PM",
    });
    expect(board.groups[0]?.clients.map((client) => client.internalName)).toEqual([
      "Celtic",
      "FN",
    ]);
    expect(board.bangladeshTime).toBe("8:00:00 PM");
    expect(board.bangladeshDayPeriod).toBe("night");
  });

  it("keeps the same abbreviation in Canada on a separate Toronto clock", () => {
    const board = buildClientTimeZoneBoard(
      [
        {
          id: "usa",
          internalName: "BG",
          country: "USA",
          timeZone: "EST",
        },
        {
          id: "canada",
          internalName: "Roots",
          country: "Canada",
          timeZone: "EST",
        },
      ],
      wednesdayTenAmNewYork,
    );

    expect(board.groups.map((group) => group.key)).toEqual([
      "America/New_York",
      "America/Toronto",
    ]);
  });

  it("lists unmapped clients in a bottom group without inventing a clock", () => {
    const board = buildClientTimeZoneBoard(
      [
        {
          id: "hunny",
          internalName: "Hunny",
          country: "UK",
          timeZone: null,
        },
        {
          id: "bg",
          internalName: "BG",
          country: "USA",
          timeZone: "PST",
        },
        {
          id: "unknown-zone",
          internalName: "Mystery",
          country: "USA",
          timeZone: "XYZ",
        },
      ],
      wednesdayTenAmNewYork,
    );

    expect(board.groups.map((group) => group.key)).toEqual([
      "America/Los_Angeles",
      "unmapped",
    ]);
    expect(board.groups[1]).toMatchObject({
      key: "unmapped",
      iana: null,
      label: "Timezone not set",
      status: "unknown",
      localTime: null,
      bangladeshTime: null,
      dayPeriod: null,
    });
    expect(board.groups[1]?.clients.map((client) => client.internalName)).toEqual([
      "Hunny",
      "Mystery",
    ]);
  });

  it("treats weekday 09:00 as open and 17:00 as sleeping", () => {
    const clients = [
      {
        id: "bg",
        internalName: "BG",
        country: "USA",
        timeZone: "EDT",
      },
    ];

    expect(
      buildClientTimeZoneBoard(clients, wednesdayEightFiftyNineNewYork).groups[0]
        ?.status,
    ).toBe("sleeping");
    expect(
      buildClientTimeZoneBoard(clients, wednesdayNineAmNewYork).groups[0]?.status,
    ).toBe("open");
    expect(
      buildClientTimeZoneBoard(clients, wednesdayFivePmNewYork).groups[0]?.status,
    ).toBe("sleeping");
  });

  it("treats weekend local time as sleeping even during office hours", () => {
    const board = buildClientTimeZoneBoard(
      [
        {
          id: "bg",
          internalName: "BG",
          country: "USA",
          timeZone: "EDT",
        },
      ],
      saturdayTenAmNewYork,
    );

    expect(board.groups[0]?.status).toBe("sleeping");
    expect(board.groups[0]?.localTime).toBe("10:00:00 AM");
    expect(board.groups[0]?.dayPeriod).toBe("day");
  });

  it("sorts open clocks ahead of sleeping clocks", () => {
    const board = buildClientTimeZoneBoard(
      [
        {
          id: "west",
          internalName: "BG",
          country: "USA",
          timeZone: "PST",
        },
        {
          id: "east",
          internalName: "Celtic",
          country: "USA",
          timeZone: "EDT",
        },
      ],
      wednesdayTenAmNewYork,
    );

    expect(board.groups.map((group) => group.key)).toEqual([
      "America/New_York",
      "America/Los_Angeles",
    ]);
    expect(board.groups.map((group) => group.status)).toEqual(["open", "sleeping"]);
  });

  it("marks 6:00 AM as day and 6:00 PM as night", () => {
    const clients = [
      {
        id: "bg",
        internalName: "BG",
        country: "USA",
        timeZone: "EDT",
      },
    ];
    const sixAmNewYork = new Date("2026-08-19T10:00:00.000Z");
    const sixPmNewYork = new Date("2026-08-19T22:00:00.000Z");

    const morning = buildClientTimeZoneBoard(clients, sixAmNewYork).groups[0];
    expect(morning?.localTime).toBe("6:00:00 AM");
    expect(morning?.dayPeriod).toBe("day");

    const evening = buildClientTimeZoneBoard(clients, sixPmNewYork).groups[0];
    expect(evening?.localTime).toBe("6:00:00 PM");
    expect(evening?.dayPeriod).toBe("night");
  });
});
