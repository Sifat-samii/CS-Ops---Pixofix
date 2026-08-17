import { describe, expect, it } from "vitest";

import {
  CLIENT_ERRORS,
  clientIsComplete,
  ianaTimeZone,
  normalizeClientCountry,
  normalizeClientTimeZone,
  normalizeOptionalClientEmail,
  normalizeOptionalClientText,
  parseAddressList,
  parseClientNotes,
  requireInternalName,
} from "../../lib/clients/domain/normalize";

describe("client completeness", () => {
  it("is incomplete when no contact has an email", () => {
    expect(clientIsComplete([])).toBe(false);
    expect(clientIsComplete([{ email: null }])).toBe(false);
    expect(clientIsComplete([{ email: "  " }])).toBe(false);
  });

  it("is complete when any contact has an email", () => {
    expect(
      clientIsComplete([{ email: null }, { email: "eve@birdygrey.com" }]),
    ).toBe(true);
  });
});

describe("client field normalization", () => {
  it("requires a trimmed internal name of 128 characters or fewer", () => {
    expect(requireInternalName("  FN ")).toBe("FN");
    expect(() => requireInternalName("  ")).toThrow(CLIENT_ERRORS.INVALID_INTERNAL_NAME);
    expect(() => requireInternalName("x".repeat(129))).toThrow(
      CLIENT_ERRORS.INVALID_INTERNAL_NAME,
    );
  });

  it("maps known country aliases and stores blank as null", () => {
    expect(normalizeClientCountry("")).toBeNull();
    expect(normalizeClientCountry(" UK ")).toBe("UK");
    expect(normalizeClientCountry("Uk")).toBe("UK");
    expect(normalizeClientCountry("USA")).toBe("USA");
    expect(normalizeClientCountry("CANADA")).toBe("Canada");
    expect(normalizeClientCountry("NEW ZEALAND / Auckland")).toBe("New Zealand");
    expect(normalizeClientCountry("NORWAY")).toBe("Norway");
    expect(normalizeClientCountry("Australia")).toBe("Australia");
  });

  it("trims and uppercases timezone abbreviations", () => {
    expect(normalizeClientTimeZone("")).toBeNull();
    expect(normalizeClientTimeZone(" pst ")).toBe("PST");
    expect(normalizeClientTimeZone("GMT")).toBe("GMT");
  });

  it("stores blank optional text as null and rejects oversized notes", () => {
    expect(normalizeOptionalClientText("  ", 2000)).toBeNull();
    expect(normalizeOptionalClientText("House follow-up", 2000)).toBe(
      "House follow-up",
    );
    expect(() => normalizeOptionalClientText("x".repeat(2001), 2000)).toThrow(
      CLIENT_ERRORS.INVALID_NOTES,
    );
  });

  it("lowercases emails and rejects invalid addresses", () => {
    expect(normalizeOptionalClientEmail("  ")).toBeNull();
    expect(normalizeOptionalClientEmail(" Eve@BirdyGrey.com ")).toBe(
      "eve@birdygrey.com",
    );
    expect(() => normalizeOptionalClientEmail("not-an-email")).toThrow(
      CLIENT_ERRORS.INVALID_EMAIL,
    );
  });
});

describe("client notes parsing", () => {
  it("marks House Account and clears that phrase from notes", () => {
    expect(parseClientNotes("House Account")).toEqual({
      houseAccount: true,
      notes: null,
      internalEmails: [],
    });
    expect(parseClientNotes("House Account. Follow up Friday.")).toEqual({
      houseAccount: true,
      notes: "Follow up Friday.",
      internalEmails: [],
    });
  });

  it("extracts Include emails as internal CCs", () => {
    expect(parseClientNotes("Include nicki@pixofix.com")).toEqual({
      houseAccount: false,
      notes: null,
      internalEmails: ["nicki@pixofix.com"],
    });
    expect(parseClientNotes("Include danielle@pixofix.com")).toEqual({
      houseAccount: false,
      notes: null,
      internalEmails: ["danielle@pixofix.com"],
    });
  });

  it("treats a notes field that is only an email as an internal CC", () => {
    expect(parseClientNotes("danielle@pixofix.com")).toEqual({
      houseAccount: false,
      notes: null,
      internalEmails: ["danielle@pixofix.com"],
    });
  });
});

describe("address list parsing", () => {
  it("splits multiline and comma-separated emails", () => {
    expect(
      parseAddressList("laura@blackhalo.com\nlaurel@blackhalo.com"),
    ).toEqual([
      { name: null, email: "laura@blackhalo.com" },
      { name: null, email: "laurel@blackhalo.com" },
    ]);
  });

  it("reads display names from angle-bracket addresses", () => {
    expect(parseAddressList("Katelyn Israel <kisrael@bootbarn.com>")).toEqual([
      { name: "Katelyn Israel", email: "kisrael@bootbarn.com" },
    ]);
    expect(parseAddressList("<ben.hamilton@cubitts.com>")).toEqual([
      { name: null, email: "ben.hamilton@cubitts.com" },
    ]);
  });

  it("skips tokens that are not emails", () => {
    expect(parseAddressList("not-an-email, eve@birdygrey.com")).toEqual([
      { name: null, email: "eve@birdygrey.com" },
    ]);
  });
});

describe("client timezone mapping", () => {
  it("maps CSV abbreviations with country to an IANA zone", () => {
    expect(ianaTimeZone("GMT", "UK")).toBe("Europe/London");
    expect(ianaTimeZone("BST", "UK")).toBe("Europe/London");
    expect(ianaTimeZone("EST", "USA")).toBe("America/New_York");
    expect(ianaTimeZone("PST", "USA")).toBe("America/Los_Angeles");
    expect(ianaTimeZone("CDT", "USA")).toBe("America/Chicago");
    expect(ianaTimeZone("EDT", "Canada")).toBe("America/Toronto");
    expect(ianaTimeZone("NZST", "New Zealand")).toBe("Pacific/Auckland");
    expect(ianaTimeZone("AEST", "Australia")).toBe("Australia/Sydney");
    expect(ianaTimeZone("CEST", "Norway")).toBe("Europe/Oslo");
    expect(ianaTimeZone(null, "USA")).toBeNull();
  });
});
