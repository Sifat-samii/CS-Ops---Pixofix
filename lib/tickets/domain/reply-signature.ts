export type ReplySignaturePerson = {
  name: string;
  designation: string;
};

export const PIXOFIX_SITE = "https://www.pixofix.com/";
export const PIXOFIX_FACEBOOK = "https://www.facebook.com/pixofix/";
export const PIXOFIX_LINKEDIN = "https://www.linkedin.com/company/pixofix/";
export const PIXOFIX_BOOK = "https://www.pixofix.com/book-a-demo";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function replySignatureText(
  person: ReplySignaturePerson,
  mailboxAddress: string,
): string {
  const mailbox = mailboxAddress.trim();
  return [
    person.name,
    person.designation,
    `${mailbox} | pixofix.com`,
    "_________",
    PIXOFIX_SITE,
    PIXOFIX_FACEBOOK,
    PIXOFIX_LINKEDIN,
    `Book a call ${PIXOFIX_BOOK} & transform your product content`,
  ].join("\n");
}

export function replySignatureHtml(
  person: ReplySignaturePerson,
  mailboxAddress: string,
): string {
  const mailbox = mailboxAddress.trim();
  const mailto = `mailto:${mailbox}`;
  return [
    `<div style="font-family:Inter,Arial,sans-serif;font-size:13px;line-height:1.45;color:#111827">`,
    `<div style="width:28px;height:28px;border:2px solid #111;border-radius:999px;display:flex;align-items:center;justify-content:center"><span style="width:10px;height:10px;background:#111;display:inline-block"></span></div>`,
    `<p style="margin:10px 0 0;font-weight:700">${escapeHtml(person.name)}</p>`,
    `<p style="margin:2px 0 0;color:#6b7280;font-style:italic">${escapeHtml(person.designation)}</p>`,
    `<p style="margin:8px 0 0"><a href="${escapeHtml(mailto)}">${escapeHtml(mailbox)}</a> | <a href="${PIXOFIX_SITE}">pixofix.com</a></p>`,
    `<hr style="border:none;border-top:1px solid #111827;width:120px;margin:12px 0" />`,
    `<p style="margin:0;font-weight:700;letter-spacing:0.02em">pixofix</p>`,
    `<p style="margin:8px 0 0"><a href="${PIXOFIX_FACEBOOK}">Facebook</a> · <a href="${PIXOFIX_LINKEDIN}">LinkedIn</a> · <a href="${PIXOFIX_SITE}">Web</a></p>`,
    `<p style="margin:8px 0 0;color:#6b7280;font-style:italic"><a href="${PIXOFIX_BOOK}">Book a call</a> &amp; transform your product content</p>`,
    `</div>`,
  ].join("");
}

export function appendReplySignature(
  textBody: string,
  person: ReplySignaturePerson,
  mailboxAddress: string,
): { textBody: string; signatureHtml: string } {
  return {
    textBody: `${textBody.trim()}\n\n${replySignatureText(person, mailboxAddress)}`,
    signatureHtml: replySignatureHtml(person, mailboxAddress),
  };
}

export type VisiblePixofixSignature = {
  name: string;
  pronouns: string | null;
  designation: string;
  mailboxAddress: string;
};

function plainSignatureLine(line: string): string {
  return line.replaceAll("*", "").replaceAll(/\s+/g, " ").trim();
}

function parseSignatureNameLine(line: string): {
  name: string;
  pronouns: string | null;
} {
  const cleaned = plainSignatureLine(line);
  const withPronouns = cleaned.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (withPronouns?.[1] && withPronouns[2]) {
    return { name: withPronouns[1].trim(), pronouns: withPronouns[2].trim() };
  }
  return { name: cleaned, pronouns: null };
}

function parseMailboxLine(line: string): string | null {
  const cleaned = plainSignatureLine(line);
  const match = cleaned.match(
    /^([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})(?:\s*<[^>]+>)?\s*\|\s*pixofix\.com(?:\s*<[^>]*>)?\s*$/i,
  );
  return match?.[1] ?? null;
}

function mailboxAddressAt(
  lines: readonly string[],
  index: number,
): string | null {
  const one = parseMailboxLine(lines[index] ?? "");
  if (one) {
    return one;
  }
  return parseMailboxLine(`${lines[index] ?? ""} ${lines[index + 1] ?? ""}`);
}

function looksLikePixofixSignatureRest(rest: string): boolean {
  return /facebook\.com\/pixofix|linkedin\.com\/company\/pixofix|book-a-demo|_{3,}/i.test(
    rest,
  );
}

export function parseReplySignature(
  visible: string,
): { message: string; signature: VisiblePixofixSignature } | null {
  const lines = visible.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const mailboxAddress = mailboxAddressAt(lines, index);
    if (!mailboxAddress) {
      continue;
    }
    const rest = lines.slice(index).join("\n");
    if (!looksLikePixofixSignatureRest(rest)) {
      continue;
    }
    let cursor = index - 1;
    while (cursor >= 0 && !(lines[cursor] ?? "").trim()) {
      cursor -= 1;
    }
    const designation = plainSignatureLine(lines[cursor] ?? "");
    cursor -= 1;
    while (cursor >= 0 && !(lines[cursor] ?? "").trim()) {
      cursor -= 1;
    }
    const nameLine = (lines[cursor] ?? "").trim();
    if (!designation || !nameLine) {
      continue;
    }
    const { name, pronouns } = parseSignatureNameLine(nameLine);
    if (!name) {
      continue;
    }
    return {
      message: lines.slice(0, cursor).join("\n").trimEnd(),
      signature: {
        name,
        pronouns,
        designation,
        mailboxAddress,
      },
    };
  }
  return null;
}
