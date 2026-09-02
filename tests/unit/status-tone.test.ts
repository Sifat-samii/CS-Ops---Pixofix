import { describe, expect, it } from "vitest";

import { TICKET_STATUSES } from "../../lib/tickets/domain/status";
import {
  statusBadgeTone,
  statusTabTone,
  priorityBadgeTone,
  slaBadgeTone,
} from "../../lib/tickets/domain/status-tone";
import { TICKET_PRIORITIES } from "../../lib/tickets/domain/priority";

describe("statusTabTone", () => {
  it("gives every status a distinct bright pill class", () => {
    const tones = TICKET_STATUSES.map((status) => statusTabTone(status));

    expect(new Set(tones).size).toBe(TICKET_STATUSES.length);
    expect(statusTabTone("NEW")).toContain("cyan");
    expect(statusTabTone("OPEN")).toContain("accent");
    expect(statusTabTone("PENDING_CUSTOMER")).toContain("warning");
    expect(statusTabTone("RESOLVED")).toContain("success");
  });
});

describe("statusBadgeTone", () => {
  it("maps Zendesk solid fills: New orange, Open red", () => {
    const tones = TICKET_STATUSES.map((status) => statusBadgeTone(status));

    expect(new Set(tones).size).toBe(TICKET_STATUSES.length);
    expect(statusBadgeTone("NEW")).toContain("warning");
    expect(statusBadgeTone("OPEN")).toContain("danger");
    expect(statusBadgeTone("PENDING_CUSTOMER")).toContain("accent");
    expect(statusBadgeTone("ON_HOLD")).toContain("muted");
    expect(statusBadgeTone("RESOLVED")).toContain("success");
    expect(statusBadgeTone("CLOSED")).toContain("text-primary");
  });
});

describe("priorityBadgeTone", () => {
  it("uses outlined pills so priority does not match solid status badges", () => {
    const tones = TICKET_PRIORITIES.map((priority) => priorityBadgeTone(priority));

    expect(new Set(tones).size).toBe(TICKET_PRIORITIES.length);
    expect(priorityBadgeTone("CRITICAL")).toContain("border-danger");
    expect(priorityBadgeTone("CRITICAL")).not.toContain("text-white");
    expect(priorityBadgeTone("HIGH")).toContain("border-warning");
    expect(priorityBadgeTone("MEDIUM")).toContain("border-accent");
    expect(priorityBadgeTone("LOW")).toContain("border-muted");
    expect(statusBadgeTone("OPEN")).toContain("text-white");
  });
});

describe("slaBadgeTone", () => {
  it("uses outlined pills in the same family as priority, with a stronger breach fill", () => {
    expect(slaBadgeTone("healthy")).toContain("border-success");
    expect(slaBadgeTone("warning")).toContain("border-warning");
    expect(slaBadgeTone("critical")).toContain("border-danger");
    expect(slaBadgeTone("breached")).toContain("border-danger");
    expect(slaBadgeTone("breached")).toContain("bg-danger/15");
    expect(slaBadgeTone("breached")).not.toContain("text-white");
    expect(slaBadgeTone("healthy")).not.toBe(slaBadgeTone("breached"));
  });
});
