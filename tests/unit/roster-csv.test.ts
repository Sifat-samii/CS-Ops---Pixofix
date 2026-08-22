import { describe, expect, it } from "vitest";

import { ROSTER_ERRORS } from "../../lib/roster/domain/errors";
import {
  matchRosterCsv,
  parseRosterCsv,
} from "../../lib/roster/domain/roster-csv";

const DEMO_CSV = `Week 30_2026 (27 July 2026 to 02 August 2026),,,,
Morning/Shift - A  (7:00 AM - 3:00 PM),,Evening/Shift - B  (03:00 PM - 11:00 PM),,Night/Shift - C  (11:00 PM - 07:00 AM)
Name,ID No,Name,ID No,Name
Md. Mizanur Rahman Riyad,1032,Raju Ahmed,1028,Sakil Khan
Md. Abu Bakor Siddik,1220,Md. Imran Shikdar Niloy,1086,Arifur Rashid
`;

describe("roster CSV parse", () => {
  it("reads weekly Name/ID blocks including a name-only Night column", () => {
    const parsed = parseRosterCsv(DEMO_CSV);
    expect(parsed.format).toBe("blocks");
    if (parsed.format !== "blocks") {
      return;
    }
    expect(parsed.blocks.map((block) => block.label)).toEqual([
      "Morning/Shift - A  (7:00 AM - 3:00 PM)",
      "Evening/Shift - B  (03:00 PM - 11:00 PM)",
      "Night/Shift - C  (11:00 PM - 07:00 AM)",
    ]);
    expect(parsed.blocks[0]?.startTime).toBe("07:00");
    expect(parsed.blocks[0]?.endTime).toBe("15:00");
    expect(parsed.blocks[1]?.startTime).toBe("15:00");
    expect(parsed.blocks[1]?.endTime).toBe("23:00");
    expect(parsed.blocks[2]?.startTime).toBe("23:00");
    expect(parsed.blocks[2]?.endTime).toBe("07:00");
    expect(parsed.blocks[0]?.people).toEqual([
      { name: "Md. Mizanur Rahman Riyad", employeeId: "1032" },
      { name: "Md. Abu Bakor Siddik", employeeId: "1220" },
    ]);
    expect(parsed.blocks[2]?.people).toEqual([
      { name: "Sakil Khan", employeeId: null },
      { name: "Arifur Rashid", employeeId: null },
    ]);
  });

  it("reads an extra shift column between Morning and Evening", () => {
    const parsed = parseRosterCsv(`Week 1
Morning (7:00 AM - 3:00 PM),,Early Evening (1:00 PM - 9:00 PM),,Evening (3:00 PM - 11:00 PM)
Name,ID No,Name,ID No,Name,ID No
Alice,1510,Bob,1511,Cara,1512
`);
    expect(parsed.format).toBe("blocks");
    if (parsed.format !== "blocks") {
      return;
    }
    expect(parsed.blocks.map((block) => block.label)).toEqual([
      "Morning (7:00 AM - 3:00 PM)",
      "Early Evening (1:00 PM - 9:00 PM)",
      "Evening (3:00 PM - 11:00 PM)",
    ]);
    expect(parsed.blocks[1]?.startTime).toBe("13:00");
    expect(parsed.blocks[1]?.people).toEqual([
      { name: "Bob", employeeId: "1511" },
    ]);
  });

  it("rejects a file with no shift headers", () => {
    expect(() => parseRosterCsv("Name,ID No\nAlice,1510\n")).toThrow(
      ROSTER_ERRORS.CSV_NO_SHIFT_HEADERS,
    );
  });

  it("reads the weekly ID/Name/Mon–Sun grid template", () => {
    const parsed = parseRosterCsv(`Roster

Shift,Time
Morning,7:00 AM - 3:00 PM
Early Evening,1:00 PM - 9:00 PM
Evening,3:00 PM - 11:00 PM
Night,11:00 PM - 7:00 AM
Off,Sunday

ID,Name,Mon,Tue,Wed,Thu,Fri,Sat,Sun
1371,SK Afif,Morning,,Morning,,,,Off
1476,Tanha,Evening,Evening,,,,,Off
`);
    expect(parsed.format).toBe("grid");
    if (parsed.format !== "grid") {
      return;
    }
    expect(parsed.rows).toEqual([
      {
        name: "SK Afif",
        employeeId: "1371",
        days: { Mon: "Morning", Wed: "Morning", Sun: "Off" },
      },
      {
        name: "Tanha",
        employeeId: "1476",
        days: { Mon: "Evening", Tue: "Evening", Sun: "Off" },
      },
    ]);
  });
});

describe("roster CSV match", () => {
  const shifts = [
    {
      id: "shift-morning",
      name: "Morning",
      startTime: "07:00",
      endTime: "15:00",
    },
    {
      id: "shift-evening",
      name: "Evening",
      startTime: "15:00",
      endTime: "23:00",
    },
    {
      id: "shift-night",
      name: "Night",
      startTime: "23:00",
      endTime: "07:00",
    },
  ];

  it("matches ID first and name-only Night, and lists unknown people", () => {
    const result = matchRosterCsv({
      parsed: parseRosterCsv(DEMO_CSV),
      shifts,
      people: [
        {
          id: "u-riyad",
          name: "Someone Else",
          employeeId: "1032",
          role: "CS_EXECUTIVE",
        },
        {
          id: "u-sakil",
          name: "Sakil Khan",
          employeeId: "9999",
          role: "CS_EXECUTIVE",
        },
        {
          id: "u-admin",
          name: "Raju Ahmed",
          employeeId: "1028",
          role: "ADMIN",
        },
      ],
    });
    expect(result.placements).toEqual([
      expect.objectContaining({
        userId: "u-riyad",
        shiftId: "shift-morning",
      }),
      expect.objectContaining({
        userId: "u-sakil",
        shiftId: "shift-night",
      }),
    ]);
    expect(result.unmatched.map((row) => row.reason).sort()).toEqual([
      "admin_not_rosterable",
      "unknown_person",
      "unknown_person",
      "unknown_person",
    ]);
  });

  it("maps Early Evening to the extra shift, not Evening", () => {
    const result = matchRosterCsv({
      parsed: parseRosterCsv(`Week 1
Morning (7:00 AM - 3:00 PM),,Early Evening (1:00 PM - 9:00 PM),,Evening (3:00 PM - 11:00 PM)
Name,ID No,Name,ID No,Name,ID No
Alice,1510,Bob,1511,Cara,1512
`),
      shifts: [
        {
          id: "shift-morning",
          name: "Morning",
          startTime: "07:00",
          endTime: "15:00",
        },
        {
          id: "shift-evening",
          name: "Evening",
          startTime: "15:00",
          endTime: "23:00",
        },
        {
          id: "shift-early",
          name: "Early Evening",
          startTime: "13:00",
          endTime: "21:00",
        },
      ],
      people: [
        {
          id: "u-bob",
          name: "Bob",
          employeeId: "1511",
          role: "CS_EXECUTIVE",
        },
      ],
    });
    expect(result.placements).toEqual([
      expect.objectContaining({ userId: "u-bob", shiftId: "shift-early" }),
    ]);
  });

  it("matches per-day grid cells and skips Off", () => {
    const result = matchRosterCsv({
      parsed: parseRosterCsv(`ID,Name,Mon,Tue,Wed,Thu,Fri,Sat,Sun
1371,SK Afif,Morning,,Morning,,,,Off
1476,Tanha,Evening,Evening,,,,,Off
`),
      shifts,
      people: [
        {
          id: "u-afif",
          name: "SK Afif",
          employeeId: "1371",
          role: "CS_EXECUTIVE",
        },
        {
          id: "u-tanha",
          name: "Tanha",
          employeeId: "1476",
          role: "CS_EXECUTIVE",
        },
      ],
    });
    expect(result.placements).toEqual([
      expect.objectContaining({
        userId: "u-afif",
        shiftId: "shift-morning",
        weekday: "Mon",
      }),
      expect.objectContaining({
        userId: "u-afif",
        shiftId: "shift-morning",
        weekday: "Wed",
      }),
      expect.objectContaining({
        userId: "u-tanha",
        shiftId: "shift-evening",
        weekday: "Mon",
      }),
      expect.objectContaining({
        userId: "u-tanha",
        shiftId: "shift-evening",
        weekday: "Tue",
      }),
    ]);
  });
});
