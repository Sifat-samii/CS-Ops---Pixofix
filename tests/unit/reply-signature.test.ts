import { describe, expect, it } from "vitest";

import {
  appendReplySignature,
  parseReplySignature,
  replySignatureHtml,
  replySignatureText,
} from "../../lib/tickets/domain/reply-signature";

const person = {
  name: "Md. Maruf Sarker",
  designation: "Executive | Customer Support",
};

describe("reply signature", () => {
  it("puts the sender name and designation in the plain-text signature", () => {
    const text = replySignatureText(person, "support@pixofix.com");
    expect(text).toContain("Md. Maruf Sarker");
    expect(text).toContain("Executive | Customer Support");
    expect(text).toContain("support@pixofix.com");
    expect(text).toContain("pixofix.com");
    expect(text).toContain("https://www.pixofix.com/book-a-demo");
  });

  it("uses an Admin designation when that is the profile value", () => {
    const text = replySignatureText(
      { name: "Sifat Sami", designation: "Administrator" },
      "support@pixofix.com",
    );
    expect(text).toContain("Sifat Sami");
    expect(text).toContain("Administrator");
    expect(text).not.toContain("Executive | Customer Support");
  });

  it("generates HTML with the same name, designation, and Pixofix links", () => {
    const html = replySignatureHtml(person, "support@pixofix.com");
    expect(html).toContain("Md. Maruf Sarker");
    expect(html).toContain("Executive | Customer Support");
    expect(html).toContain("https://www.pixofix.com/");
    expect(html).toContain("https://www.facebook.com/pixofix/");
    expect(html).toContain("https://www.linkedin.com/company/pixofix/");
    expect(html).toContain("https://www.pixofix.com/book-a-demo");
    expect(html).toContain("width:120px");
  });

  it("parses back the block appendReplySignature wrote", () => {
    const typed = "Files received. Thank you & kind regards,";
    const signed = appendReplySignature(
      typed,
      { name: "Sifat Sami", designation: "Administrator" },
      "support@pixofix.com",
    );
    const parsed = parseReplySignature(signed.textBody);
    expect(parsed?.message).toBe(typed);
    expect(parsed?.signature).toEqual({
      name: "Sifat Sami",
      pronouns: null,
      designation: "Administrator",
      mailboxAddress: "support@pixofix.com",
    });
  });
});
