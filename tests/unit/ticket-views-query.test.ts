import { describe, expect, it } from "vitest";

import {
  buildCanonicalTicketViewsHref,
  buildTicketViewsHref,
  clampPageToRealPage,
  normalizeWorkOverrideForBaseView,
  parseTicketViewsSearchParams,
} from "../../app/(protected)/workspace/tickets/(views)/query";

describe("ticket views query helpers", () => {
  const viewSlugs = new Set(["all-open", "my-open", "vip"]);
  const mailboxIds = new Set(["mb-1", "mb-2"]);

  it("falls back invalid view, page, and sort safely", () => {
    const parsed = parseTicketViewsSearchParams(
      { v: "missing", page: "abc", sort: "INVALID" },
      {
        defaultViewSlug: "all-open",
        mailboxIds,
        viewSlugs,
      },
    );

    expect(parsed.state.v).toBe("all-open");
    expect(parsed.state.page).toBe(1);
    expect(parsed.state.sort).toBeUndefined();
    expect(parsed.changed).toBe(true);
  });

  it("normalizes valid filters for overrides", () => {
    const parsed = parseTicketViewsSearchParams(
      {
        v: "vip",
        q: " order  ",
        status: "OPEN",
        mailbox: "mb-2",
        work: "noise",
        priority: "HIGH",
        tag: " Escalation ",
      },
      {
        defaultViewSlug: "all-open",
        mailboxIds,
        viewSlugs,
      },
    );

    expect(parsed.state).toMatchObject({
      v: "vip",
      q: "order",
      status: "OPEN",
      mailbox: "mb-2",
      work: "NOISE_ONLY",
      priority: "HIGH",
      tag: "escalation",
    });
  });

  it("preserves relevant params in pagination links", () => {
    const href = buildTicketViewsHref(
      {
        v: "vip",
        page: 2,
        sort: "LAST_ACTIVITY",
        q: "order",
        status: "OPEN",
        mailbox: "mb-1",
        priority: "HIGH",
        tag: "urgent",
      },
      { page: 3 },
    );

    expect(href).toContain("v=vip");
    expect(href).toContain("page=3");
    expect(href).toContain("sort=LAST_ACTIVITY");
    expect(href).toContain("status=OPEN");
    expect(href).toContain("priority=HIGH");
    expect(href).toContain("tag=urgent");
  });

  it("resets page when filters, sort, or view change", () => {
    const current = {
      v: "vip",
      page: 4,
      q: "order",
      status: "OPEN" as const,
    };

    const byFilter = buildTicketViewsHref(current, { q: "new search" });
    const bySort = buildTicketViewsHref(current, { sort: "OLDEST" });
    const byView = buildTicketViewsHref(current, { v: "my-open" });

    expect(byFilter).not.toContain("page=");
    expect(bySort).not.toContain("page=");
    expect(byView).not.toContain("page=");
  });

  it("flags empty/noisy params as changed for canonical redirect", () => {
    const parsed = parseTicketViewsSearchParams(
      {
        v: "my-open",
        q: "",
        status: "",
        priority: "",
        mailbox: "",
        work: "",
        sort: "",
        tag: "   ",
        page: "1",
      },
      {
        defaultViewSlug: "all-open",
        mailboxIds,
        viewSlugs,
      },
    );

    expect(parsed.changed).toBe(true);
    expect(buildTicketViewsHref(parsed.state)).toBe("/workspace/tickets?v=my-open");
  });

  it("removes the default view slug from canonical redirect targets", () => {
    const parsed = parseTicketViewsSearchParams(
      { v: "missing", sort: "INVALID" },
      {
        defaultViewSlug: "all-open",
        mailboxIds,
        viewSlugs,
      },
    );

    expect(parsed.changed).toBe(true);
    expect(
      buildCanonicalTicketViewsHref(parsed.state, "all-open"),
    ).toBe("/workspace/tickets");
  });

  it("clamps out-of-range positive page to last page", () => {
    expect(clampPageToRealPage({ page: 7, pageCount: 3, total: 25 })).toEqual({
      page: 3,
      changed: true,
    });
    expect(clampPageToRealPage({ page: 2, pageCount: 0, total: 0 })).toEqual({
      page: 2,
      changed: false,
    });
  });

  it("removes ineffective work overrides for non-both base views", () => {
    expect(normalizeWorkOverrideForBaseView("WORK_ONLY", "NOISE_ONLY")).toBeUndefined();
    expect(normalizeWorkOverrideForBaseView("WORK_ONLY", "WORK_ONLY")).toBeUndefined();
    expect(normalizeWorkOverrideForBaseView("NOISE_ONLY", "WORK_ONLY")).toBeUndefined();
    expect(normalizeWorkOverrideForBaseView("BOTH", "NOISE_ONLY")).toBe("NOISE_ONLY");
  });
});
