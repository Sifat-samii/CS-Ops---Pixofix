import { describe, expect, it } from "vitest";

import { analyzeEmailResources, classifyEmailAttachment } from "../../lib/tickets/domain/email-resources";
import { appendReplySignature } from "../../lib/tickets/domain/reply-signature";

describe("email resources", () => {
  it("excludes the application's generated HTML footer as well as its plaintext signature", () => {
    const signed = appendReplySignature("See https://work.test/proof", { name: "Agent", designation: "Support" }, "support@pixofix.test");
    const analysis = analyzeEmailResources({ textBody: signed.textBody, htmlBody: `<p>See https://work.test/proof</p>${signed.signatureHtml}`, direction: "OUTBOUND" });
    expect(analysis.links.map((link) => link.url)).toEqual(["https://work.test/proof"]);
  });

  it("preserves explicit href punctuation that is part of a token or fragment", () => {
    const analysis = analyzeEmailResources({ textBody: "", htmlBody: '<a href="https://work.test/share?token=abc!">Token</a><a href="https://work.test/share#v1.">Version</a>' });
    expect(analysis.links.map((link) => link.url)).toEqual(["https://work.test/share?token=abc!", "https://work.test/share#v1."]);
  });

  it("does not turn a decorative social image anchor into a resource link", () => {
    const analysis = analyzeEmailResources({ textBody: "", htmlBody: '<p>Hello</p><a href="https://linkedin.com/company/example"><img src="cid:linkedin"></a>' });
    expect(analysis.links).toEqual([]);
  });

  it("does not hide an explicit deliverable with the same filename as a signature image", () => {
    const analysis = analyzeEmailResources({ textBody: "Please see attached logo.png", htmlBody: '<p>Please see attached logo.png</p><div class="gmail_signature"><img src="cid:signature" alt="logo.png"></div>' });
    expect(classifyEmailAttachment({ fileName: "logo.png", mimeType: "image/png", sizeBytes: 100, contentId: "deliverable", contentDisposition: "attachment", emailResourceKind: "FILE" }, analysis)).toBe("FILE");
  });
  it("preserves full sharing URLs and ordinary body links, without footer or quoted links", () => {
    const analysis = analyzeEmailResources({
      textBody: "Files https://www.dropbox.com/s/abc?dl=0&token=secret#files\nReference https://studio.test/lookbook\n\n-- \nAda\nhttps://studio.test/\n\nOn Monday, Ben wrote:\nhttps://old.test/",
    });
    expect(analysis.links.map((link) => link.url)).toEqual([
      "https://www.dropbox.com/s/abc?dl=0&token=secret#files",
      "https://studio.test/lookbook",
    ]);
  });

  it("reads HTML-only links and identifies body CID images separately from signatures", () => {
    const analysis = analyzeEmailResources({
      textBody: "",
      htmlBody: '<p>Compare this <img src="cid:reference@studio" alt="reference.jpg"></p><p><a href="https://drive.google.com/file/d/1?resourcekey=a&amp;usp=sharing">Project folder</a></p><div class="gmail_signature"><img src="cid:logo@studio" alt="Company logo"><a href="https://studio.test/">Our website</a></div><blockquote class="gmail_quote"><a href="https://old.test/">Old</a></blockquote>',
    });
    expect(analysis.links).toEqual([{ url: "https://drive.google.com/file/d/1?resourcekey=a&usp=sharing", title: "Project folder", host: "drive.google.com" }]);
    expect(classifyEmailAttachment({ fileName: "reference.jpg", mimeType: "image/jpeg", sizeBytes: 100, contentId: "<reference@studio>" }, analysis)).toBe("BODY_IMAGE");
    expect(classifyEmailAttachment({ fileName: "image001.png", mimeType: "image/png", sizeBytes: 10_000, contentId: "logo@studio" }, analysis)).toBe("DECORATIVE");
  });

  it("keeps a genuine logo deliverable or tiny screenshot when provided in the body", () => {
    const analysis = analyzeEmailResources({ textBody: "Please review logo.png", htmlBody: '<p><img src="cid:asset" alt="logo.png"></p>' });
    expect(classifyEmailAttachment({ fileName: "logo.png", mimeType: "image/png", sizeBytes: 32, contentId: "asset" }, analysis)).toBe("BODY_IMAGE");
    expect(classifyEmailAttachment({ fileName: "logo-final.png", mimeType: "image/png", sizeBytes: 12, contentDisposition: "attachment" }, analysis)).toBe("FILE");
  });

  it("does not fetch external images and exposes useful ones as links, excluding trackers", () => {
    const analysis = analyzeEmailResources({ textBody: "", htmlBody: '<p><img src="https://assets.studio.test/reference.jpg?token=abc" alt="Reference image" width="600"></p><img src="https://tracker.test/open" width="1" height="1"><a href="javascript:alert(1)">bad</a><script>https://script.test</script>' });
    expect(analysis.links).toEqual([{ url: "https://assets.studio.test/reference.jpg?token=abc", title: "Reference image", host: "assets.studio.test" }]);
  });

  it("recognizes a plain contact footer without cutting a useful link after a simple thank-you", () => {
    const footer = analyzeEmailResources({ textBody: "See https://studio.test/reference\n\nBest regards,\nAda Smith\nStudio Manager\nada@studio.test\nhttps://studio.test/" });
    expect(footer.links.map((l) => l.url)).toEqual(["https://studio.test/reference"]);
    const body = analyzeEmailResources({ textBody: "Thank you!\nHere are the references https://studio.test/reference" });
    expect(body.links).toHaveLength(1);
  });

  it("uses both representations without reintroducing an HTML signature through plaintext", () => {
    const analysis = analyzeEmailResources({ textBody: "Please see https://work.test/file\nAda\nhttps://company.test/", htmlBody: '<p>Please see <a href="https://work.test/file">File</a></p><div class="gmail_signature">Ada <a href="https://company.test/">Website</a></div>' });
    expect(analysis.links.map((l) => l.url)).toEqual(["https://work.test/file"]);
  });

  it("keeps unknown image files rather than guessing based on filename or size", () => {
    expect(classifyEmailAttachment({ fileName: "image001.png", mimeType: "image/png", sizeBytes: 30 }, analyzeEmailResources({ textBody: "Please see attached" }))).toBe("UNKNOWN");
  });
});
