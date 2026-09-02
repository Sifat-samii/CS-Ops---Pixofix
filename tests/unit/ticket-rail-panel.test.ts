import { describe, expect, it } from "vitest";

import {
  parseTicketRailPanelOpen,
  parseTicketRailPanelOpenDefaultClosed,
  ticketRailPanelOpenServerSnapshot,
} from "../../lib/tickets/domain/ticket-rail-panel";

describe("parseTicketRailPanelOpen", () => {
  it("defaults to open when nothing is stored", () => {
    expect(parseTicketRailPanelOpen(null)).toBe(true);
  });

  it("treats 0 as closed", () => {
    expect(parseTicketRailPanelOpen("0")).toBe(false);
  });

  it("treats 1 as open", () => {
    expect(parseTicketRailPanelOpen("1")).toBe(true);
  });
});

describe("parseTicketRailPanelOpenDefaultClosed", () => {
  it("defaults to closed when nothing is stored", () => {
    expect(parseTicketRailPanelOpenDefaultClosed(null)).toBe(false);
  });

  it("treats 0 as closed and 1 as open", () => {
    expect(parseTicketRailPanelOpenDefaultClosed("0")).toBe(false);
    expect(parseTicketRailPanelOpenDefaultClosed("1")).toBe(true);
  });
});

describe("ticketRailPanelOpenServerSnapshot", () => {
  it("is always open so SSR does not read sessionStorage", () => {
    expect(ticketRailPanelOpenServerSnapshot()).toBe(true);
  });
});
