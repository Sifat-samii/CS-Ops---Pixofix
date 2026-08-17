import { describe, expect, it } from "vitest";

import { validateAttachmentMeta } from "../../lib/attachments/pipeline";

describe("attachment allowlists", () => {
  it("rejects oversized or disallowed MIME types", () => {
    expect(() =>
      validateAttachmentMeta({
        mimeType: "application/pdf",
        sizeBytes: 40 * 1024 * 1024,
      }),
    ).toThrow(/size/);
    expect(() =>
      validateAttachmentMeta({
        mimeType: "application/x-msdownload",
        sizeBytes: 1024,
      }),
    ).toThrow(/type/);
  });

  it("accepts an allowed PDF", () => {
    expect(() =>
      validateAttachmentMeta({
        mimeType: "application/pdf",
        sizeBytes: 1024,
      }),
    ).not.toThrow();
  });
});
