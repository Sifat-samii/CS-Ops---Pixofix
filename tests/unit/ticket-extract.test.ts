import { describe, expect, it } from "vitest";

import { extractFileLinks } from "../../lib/tickets/domain/extract-assets";
import { extractClientDue } from "../../lib/tickets/domain/extract-due";
import { extractProjectReference } from "../../lib/tickets/domain/extract-reference";

describe("extractFileLinks", () => {
  it("retains access parameters and excludes signature and quoted file links", () => {
    const links = extractFileLinks("See https://drive.google.com/file/d/1?resourcekey=key&token=abc#view\n\n-- \nhttps://www.dropbox.com/footer?dl=0\n\nOn Monday, Ada wrote:\nhttps://we.tl/old");
    expect(links).toEqual([{ url: "https://drive.google.com/file/d/1?resourcekey=key&token=abc#view", host: "drive.google.com", provider: "DRIVE" }]);
  });
  it("extracts Dropbox and Frame.io links with providers", () => {
    const links = extractFileLinks(
      "files https://www.dropbox.com/s/abc/pack.zip and https://app.frame.io/reviews/xyz",
    );
    expect(links.map((l) => l.provider).sort()).toEqual(["DROPBOX", "FRAME_IO"]);
  });
});

describe("extractProjectReference", () => {
  it("reads Pixofix Ref and Order tokens", () => {
    expect(extractProjectReference("YETI", "Pixofix Ref: 30554")).toBe("30554");
    expect(extractProjectReference("Order: 25033 ready", "")).toBe("25033");
  });
});

describe("extractClientDue", () => {
  it("parses an explicit PST due date", () => {
    const sentAt = new Date("2026-08-01T00:00:00.000Z");
    const parsed = extractClientDue("Due Date: 8/21 by 12 PM PST", sentAt);
    expect(parsed.clientDueAt).toBeInstanceOf(Date);
    expect(parsed.clientDueAt?.toISOString()).toContain("2026-08-21");
  });

  it("keeps the raw due phrase as the label when timezone is missing", () => {
    const sentAt = new Date("2026-08-01T00:00:00.000Z");
    const labeled = extractClientDue("please deliver by tomorrow at 9 AM", sentAt);
    expect(labeled.clientDueAt).toBeNull();
    expect(labeled.clientDueLabel).toBe("please deliver by tomorrow at 9 AM");
  });

  it("ignores unrelated meeting times", () => {
    const sentAt = new Date("2026-08-01T00:00:00.000Z");
    expect(extractClientDue("Meeting at 9 AM", sentAt)).toEqual({
      clientDueAt: null,
      clientDueLabel: null,
    });
  });
});
