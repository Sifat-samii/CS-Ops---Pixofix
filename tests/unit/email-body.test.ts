import { describe, expect, it } from "vitest";

import {
  gmailDisplayLines,
  gmailPlaintextParagraphs,
  splitVisibleEmail,
  visibleEmailBody,
} from "../../lib/tickets/domain/email-body";
import { appendReplySignature } from "../../lib/tickets/domain/reply-signature";

const travisInbound = `Hi Afif,

I have another quick recolor job for you.

I have separated the images into folders named for the colors they need to be matched to.

You can find these folders and color references at the link below.

Asset Link:

https://www.dropbox.com/scl/fo/example/AKUM?rlkey=abc&dl=0

Please let me know if you have any questions,

Travis`;

const quotedHistory = `On Tue, Aug 25, 2026 at 9:18 AM Travis Dorn <Travis.Dorn@barcouniforms.com>
wrote:

> Hi Afif,
>
> I have another quick recolor job for you.`;

const pixofixSignature = `*Afif Hossain* (he/him)

*Executive | Customer Support*

Support@pixofix.com <Support.cs@pixofix.com> *|* pixofix.com
<https://www.pixofix.com/>

*_______________*

<https://www.pixofix.com/>
<https://www.facebook.com/pixofix>
<https://www.linkedin.com/company/pixofix/> <https://www.pixofix.com/>

*Book a call* <https://www.pixofix.com/book-a-demo> *& transform your
product content*`;

const nickReply = `Hi Nick,

Just a quick question regarding the masking. Could you please confirm whether any masking is required for these images? We would appreciate your guidance on this.

Thank you & kind regards,

${pixofixSignature}`;

const gmailWrappedQuote = `On Mon, Aug 24, 2026 at 6:32\u202fPM Correction Datadesh <
correction.datadesh@gmail.com> wrote:

> Please note that the deadline mentioned in our previous email was
> mistakenly written as AM instead of PM.`;

describe("visibleEmailBody", () => {
  it("keeps the customer message and drops Gmail quoted history", () => {
    const body = `${travisInbound}\n\n${quotedHistory}`;
    expect(visibleEmailBody(body, "INBOUND")).toBe(travisInbound);
  });

  it("drops Original Message quoted history", () => {
    const body = `Thanks.\n\n-----Original Message-----\nFrom: Ada`;
    expect(visibleEmailBody(body, "INBOUND")).toBe("Thanks.");
  });

  it("does not strip the customer's own sign-off when there is no quote", () => {
    expect(visibleEmailBody(travisInbound, "INBOUND")).toBe(travisInbound);
  });

  it("keeps greeting through signature and drops Gmail three-dots quoted history", () => {
    const body = `${nickReply}\n\n${gmailWrappedQuote}`;
    expect(visibleEmailBody(body, "OUTBOUND")).toBe(nickReply);
  });

  it("drops a wrapped On … wrote: header with no signature", () => {
    const body = `Does this picture help?\n[image: image.png]\n\n${gmailWrappedQuote}`;
    expect(visibleEmailBody(body, "OUTBOUND")).toBe(
      "Does this picture help?\n[image: image.png]",
    );
  });

  it("drops a trailing quoted-line thread when Gmail omits On wrote", () => {
    const body = `Please follow the updated deadline.\n\n> Please note that the deadline\n> was AM instead of PM.\n>`;
    expect(visibleEmailBody(body, "INBOUND")).toBe(
      "Please follow the updated deadline.",
    );
  });

  it("keeps a generated reply signature in the visible outbound body", () => {
    const typed =
      "Hi Travis,\n\nWell received. We will review the requirements.\n\nThank you & kind regards,";
    const signed = appendReplySignature(
      typed,
      {
        name: "Faria Rahman Tanha",
        designation: "Executive | Customer Support",
      },
      "support@pixofix.com",
    );
    expect(visibleEmailBody(`${signed.textBody}\n\n${quotedHistory}`, "OUTBOUND")).toBe(
      signed.textBody,
    );
  });

  it("leaves internal notes unchanged", () => {
    const note = `Called the client.\n\nOn Tue, someone wrote:\n> old`;
    expect(visibleEmailBody(note, "INTERNAL")).toBe(note);
  });
});

describe("splitVisibleEmail", () => {
  it("renders a pasted Gmail Pixofix signature separately from the letter", () => {
    const split = splitVisibleEmail(`${nickReply}\n\n${gmailWrappedQuote}`, "OUTBOUND");
    expect(split.message).toBe(
      "Hi Nick,\n\nJust a quick question regarding the masking. Could you please confirm whether any masking is required for these images? We would appreciate your guidance on this.\n\nThank you & kind regards,",
    );
    expect(split.signature).toEqual({
      name: "Afif Hossain",
      pronouns: "he/him",
      designation: "Executive | Customer Support",
      mailboxAddress: "Support@pixofix.com",
    });
  });

  it("keeps a client email entirely as text, including their own sign-off", () => {
    const split = splitVisibleEmail(
      `${travisInbound}\n\n${pixofixSignature}`,
      "INBOUND",
    );
    expect(split.signature).toBeNull();
    expect(split.message).toContain("Travis");
    expect(split.message).toContain("*Afif Hossain*");
  });

  it("renders a generated reply signature for any sender, including Admin", () => {
    const typed = "Files received. Thank you & kind regards,";
    const signed = appendReplySignature(
      typed,
      { name: "Sifat Sami", designation: "Administrator" },
      "support@pixofix.com",
    );
    const split = splitVisibleEmail(signed.textBody, "OUTBOUND");
    expect(split.message).toBe(typed);
    expect(split.signature).toEqual({
      name: "Sifat Sami",
      pronouns: null,
      designation: "Administrator",
      mailboxAddress: "support@pixofix.com",
    });
  });

  it("does not treat a customer sign-off as a Pixofix signature", () => {
    const split = splitVisibleEmail(travisInbound, "INBOUND");
    expect(split.message).toBe(travisInbound);
    expect(split.signature).toBeNull();
  });

  it("parses a Gmail signature with no space before pronouns", () => {
    const body = `Hi Travis,\n\nWell received.\n\nThank you & kind regards,\n\n*Faria Rahman Tanha*(she/her)\n\n*Executive | Customer Support*\n\nSupport@pixofix.com <Support.cs@pixofix.com> *|* pixofix.com\n<https://www.pixofix.com/>\n\n*_______________*\n\n<https://www.facebook.com/pixofix>\n<https://www.linkedin.com/company/pixofix/>\n\n*Book a call* <https://www.pixofix.com/book-a-demo>`;
    const split = splitVisibleEmail(body, "OUTBOUND");
    expect(split.message).toBe("Hi Travis,\n\nWell received.\n\nThank you & kind regards,");
    expect(split.signature).toEqual({
      name: "Faria Rahman Tanha",
      pronouns: "she/her",
      designation: "Executive | Customer Support",
      mailboxAddress: "Support@pixofix.com",
    });
  });
});

describe("gmailPlaintextParagraphs", () => {
  it("keeps a spaced client sign-off as its own paragraph of plain text", () => {
    const paragraphs = gmailPlaintextParagraphs(travisInbound);
    expect(paragraphs.at(-1)).toBe("Travis");
    expect(paragraphs.join("\n\n")).toBe(travisInbound);
  });

  it("inserts a Gmail-style blank line after a packed thanks sign-off", () => {
    const paragraphs = gmailPlaintextParagraphs(
      "The files are on Dropbox.\nThanks,\nJohn Smith\nDirector of Operations\nBarco Uniforms",
    );
    expect(paragraphs).toEqual([
      "The files are on Dropbox.\nThanks,",
      "John Smith\nDirector of Operations\nBarco Uniforms",
    ]);
  });

  it("keeps a -- signature delimiter as Gmail plaintext with breathing room", () => {
    const paragraphs = gmailPlaintextParagraphs(
      "Please ship today.\n--\nAlicia Chen\nProduction Lead",
    );
    expect(paragraphs).toEqual([
      "Please ship today.",
      "--",
      "Alicia Chen\nProduction Lead",
    ]);
  });

  it("collapses long runs of blank lines", () => {
    expect(gmailPlaintextParagraphs("Hi.\n\n\n\nTravis")).toEqual([
      "Hi.",
      "Travis",
    ]);
  });
});

const aimeeInbound = `Hey Guys,

Our latest batch of images that have come back are extremely dark, they seem dark than when we uploaded them, is there any way e can fix this?

Thanks

--
Aimée Martin
*Book a meeting with me Here <https://calendly.com/aimee-vintage-threads/> *
*Studio Operations Manager*
*07479422292*
*https://vintage-threads.com <https://vintage-threads.com/>*`;

describe("gmailDisplayLines", () => {
  it("renders a client -- signature like Gmail: italic grey text, Here as a link, site URL not italic", () => {
    const lines = gmailDisplayLines(aimeeInbound).filter(
      (line) => line.kind !== "blank",
    );
    const kinds = lines.map((line) => line.kind);
    expect(kinds[0]).toBe("body");
    expect(lines[0]?.runs).toEqual([
      { text: "Hey Guys,", italic: false },
    ]);
    expect(kinds).toContain("delimiter");
    expect(kinds.at(-1)).toBe("signature");

    const hereLine = lines.find((line) =>
      line.runs.some((run) => run.text === "Here"),
    );
    expect(hereLine?.kind).toBe("signature");
    expect(hereLine?.runs).toEqual([
      { text: "Book a meeting with me ", italic: true },
      {
        text: "Here",
        href: "https://calendly.com/aimee-vintage-threads/",
        italic: true,
      },
    ]);

    const title = lines.find((line) =>
      line.runs.some((run) => run.text === "Studio Operations Manager"),
    );
    expect(title?.runs).toEqual([
      { text: "Studio Operations Manager", italic: true },
    ]);

    const site = lines.find((line) =>
      line.runs.some((run) => run.text.includes("vintage-threads.com")),
    );
    expect(site?.runs).toEqual([
      {
        text: "https://vintage-threads.com",
        href: "https://vintage-threads.com/",
        italic: false,
      },
    ]);

    const name = lines.find((line) =>
      line.runs.some((run) => run.text === "Aimée Martin"),
    );
    expect(name?.kind).toBe("signature");
    expect(name?.runs).toEqual([{ text: "Aimée Martin", italic: true }]);
  });

  it("turns a bare https link in the letter into a clickable run", () => {
    const lines = gmailDisplayLines(travisInbound);
    const dropbox = lines.find((line) =>
      line.runs.some((run) => run.href?.includes("dropbox.com")),
    );
    expect(dropbox?.kind).toBe("body");
    expect(dropbox?.runs).toEqual([
      {
        text: "https://www.dropbox.com/scl/fo/example/AKUM?rlkey=abc&dl=0",
        href: "https://www.dropbox.com/scl/fo/example/AKUM?rlkey=abc&dl=0",
        italic: false,
      },
    ]);
  });

  it("keeps javascript: and data: text from becoming a href", () => {
    const lines = gmailDisplayLines(
      "Click javascript:alert(1) and data:text/html,x",
    );
    expect(lines.flatMap((line) => line.runs).every((run) => !run.href)).toBe(
      true,
    );
  });

  it("does not treat a sign-off without -- as a Gmail signature block", () => {
    const lines = gmailDisplayLines(
      "Please ship today.\nThanks,\nJohn Smith\nDirector of Operations",
    );
    const john = lines.find((line) =>
      line.runs.some((run) => run.text.includes("John Smith")),
    );
    expect(john?.kind).toBe("body");
    expect(john?.runs.every((run) => run.italic === false)).toBe(true);
  });

  it("turns a www. address into an https link", () => {
    const lines = gmailDisplayLines("See www.example.com for files.");
    const site = lines
      .flatMap((line) => line.runs)
      .find((run) => run.text === "www.example.com");
    expect(site?.href).toBe("https://www.example.com/");
    expect(site?.italic).toBe(false);
  });

  it("does not turn a mailto: address into a href", () => {
    const lines = gmailDisplayLines("Write mailto:office@example.com please");
    expect(lines.flatMap((line) => line.runs).every((run) => !run.href)).toBe(
      true,
    );
  });
});
