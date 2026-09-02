import {
  parseReplySignature,
  type VisiblePixofixSignature,
} from "./reply-signature";

export type EmailDirection = "INBOUND" | "OUTBOUND" | "INTERNAL";

const GMAIL_QUOTE_HEADER_LINES = 5;

function normalizeEmailText(body: string): string {
  return body
    .replaceAll("\u00a0", " ")
    .replaceAll("\u202f", " ")
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n");
}

function unquoteLine(line: string): string {
  return line.replace(/^>+\s*/, "");
}

function isQuoteHeaderStart(line: string): boolean {
  const text = unquoteLine(line);
  if (/^-{5,}\s*Original Message\s*-{5,}/i.test(text)) {
    return true;
  }
  if (/^-{5,}\s*Forwarded Message\s*-{5,}/i.test(text)) {
    return true;
  }
  if (/^Begin forwarded message:\s*$/i.test(text)) {
    return true;
  }
  return false;
}

function isGmailOnWroteHeader(lines: readonly string[], start: number): boolean {
  const first = unquoteLine(lines[start] ?? "");
  if (!/^On\s/.test(first)) {
    return false;
  }
  const window = lines
    .slice(start, start + GMAIL_QUOTE_HEADER_LINES)
    .map(unquoteLine)
    .join("\n");
  return /\bwrote:\s*$/im.test(window);
}

function isOutlookFromSentHeader(
  lines: readonly string[],
  start: number,
): boolean {
  const from = unquoteLine(lines[start] ?? "");
  const sent = unquoteLine(lines[start + 1] ?? "");
  return /^From:\s.+/i.test(from) && /^Sent:\s/i.test(sent);
}

function stripTrailingQuotedLines(body: string): string {
  const lines = body.split("\n");
  let end = lines.length;
  let removedQuote = false;
  while (end > 0) {
    const line = lines[end - 1] ?? "";
    if (line.trim() === "") {
      end -= 1;
      continue;
    }
    if (/^>/.test(line)) {
      removedQuote = true;
      end -= 1;
      continue;
    }
    break;
  }
  if (!removedQuote) {
    return body.trimEnd();
  }
  return lines.slice(0, end).join("\n").trimEnd();
}

export function stripQuotedHistory(body: string): string {
  const normalized = normalizeEmailText(body);
  const lines = normalized.split("\n");
  let cutLine = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (
      isQuoteHeaderStart(lines[index] ?? "") ||
      isGmailOnWroteHeader(lines, index) ||
      isOutlookFromSentHeader(lines, index)
    ) {
      cutLine = index;
      break;
    }
  }
  const visible =
    cutLine >= 0 ? lines.slice(0, cutLine).join("\n") : normalized;
  return stripTrailingQuotedLines(visible);
}

export function visibleEmailBody(
  textBody: string,
  direction: EmailDirection,
): string {
  if (direction === "INTERNAL") {
    return textBody;
  }
  return stripQuotedHistory(textBody).trimEnd();
}

export function splitVisibleEmail(
  textBody: string,
  direction: EmailDirection,
): { message: string; signature: VisiblePixofixSignature | null } {
  const visible = visibleEmailBody(textBody, direction);
  if (direction !== "OUTBOUND") {
    return { message: visible, signature: null };
  }
  const extracted = parseReplySignature(visible);
  if (!extracted) {
    return { message: visible, signature: null };
  }
  return extracted;
}

const CLOSING_LINE =
  /^(thanks(?:\s+you(?:\s+(?:so\s+much|very\s+much))?)?|thank\s+you(?:\s+(?:so\s+much|very\s+much))?|best(?:\s+regards)?|kind\s+regards|warm\s+regards|regards|cheers|sincerely|many\s+thanks)[,!]?\s*$/i;

function isSignatureDash(line: string): boolean {
  return /^-- ?$/.test(line.trimEnd());
}

function isMobileSentFrom(line: string): boolean {
  return /^sent from my (iphone|ipad|android)\b/i.test(line.trim());
}

export function spaceGmailPlaintext(body: string): string {
  const collapsed = normalizeEmailText(body).replaceAll(/\n{3,}/g, "\n\n");
  const lines = collapsed.split("\n");
  const out: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const next = lines[index + 1];
    out.push(line);
    if (next === undefined) {
      continue;
    }
    if (next.trim() === "") {
      continue;
    }
    if (
      CLOSING_LINE.test(line.trim()) ||
      isSignatureDash(next) ||
      isSignatureDash(line) ||
      isMobileSentFrom(next)
    ) {
      out.push("");
    }
  }
  return out.join("\n").replaceAll(/\n{3,}/g, "\n\n").trimEnd();
}

export function gmailPlaintextParagraphs(body: string): string[] {
  return spaceGmailPlaintext(body)
    .split(/\n{2,}/)
    .map((part) => part.replace(/[ \t]+$/gm, ""))
    .filter((part) => part.trim().length > 0);
}

export type GmailInlineRun = {
  text: string;
  href?: string;
  italic: boolean;
};

export type GmailDisplayLine = {
  kind: "body" | "delimiter" | "signature" | "blank";
  runs: GmailInlineRun[];
};

function safeHttpHref(raw: string): string | null {
  const trimmed = raw.trim().replace(/[),.;!?]+$/g, "");
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

function looksLikeUrlText(text: string): boolean {
  const value = text.trim();
  return /^https?:\/\//i.test(value) || /^www\./i.test(value);
}

function isUrlOnlyRuns(runs: readonly GmailInlineRun[]): boolean {
  const visible = runs.filter((run) => run.text.trim().length > 0);
  return (
    visible.length > 0 &&
    visible.every((run) => Boolean(run.href) && looksLikeUrlText(run.text))
  );
}

function coalesceRuns(runs: GmailInlineRun[]): GmailInlineRun[] {
  const out: GmailInlineRun[] = [];
  for (const run of runs) {
    if (run.text.length === 0) {
      continue;
    }
    const previous = out.at(-1);
    if (
      previous &&
      previous.italic === run.italic &&
      previous.href === run.href
    ) {
      previous.text += run.text;
      continue;
    }
    out.push({ ...run });
  }
  return out;
}

function labeledUrlAt(
  text: string,
  from: number,
): { end: number; label: string; href: string } | null {
  const slice = text.slice(from);
  const match = slice.match(/^([^\s<]+)\s+<(https?:\/\/[^>\s]+)>/i);
  if (!match?.[1] || !match[2] || match[0] === undefined) {
    return null;
  }
  const href = safeHttpHref(match[2]);
  if (!href) {
    return null;
  }
  return { end: from + match[0].length, label: match[1], href };
}

function starLinkedUrlAt(
  text: string,
  from: number,
): { end: number; label: string; href: string } | null {
  const slice = text.slice(from);
  const match = slice.match(/^\*([^*]+)\*\s+<(https?:\/\/[^>\s]+)>/i);
  if (!match?.[1] || !match[2] || match[0] === undefined) {
    return null;
  }
  const href = safeHttpHref(match[2]);
  if (!href) {
    return null;
  }
  return { end: from + match[0].length, label: match[1].trim(), href };
}

function angleUrlAt(
  text: string,
  from: number,
): { end: number; href: string; text: string } | null {
  const slice = text.slice(from);
  const match = slice.match(/^<(https?:\/\/[^>\s]+)>/i);
  if (!match?.[1] || match[0] === undefined) {
    return null;
  }
  const href = safeHttpHref(match[1]);
  if (!href) {
    return null;
  }
  return { end: from + match[0].length, href, text: match[1] };
}

function bareUrlAt(
  text: string,
  from: number,
): { end: number; href: string; text: string } | null {
  const slice = text.slice(from);
  const match = slice.match(/^(https?:\/\/[^\s<>]+)/i);
  if (!match?.[1] || match[0] === undefined) {
    return null;
  }
  const href = safeHttpHref(match[1]);
  if (!href) {
    return null;
  }
  return { end: from + match[0].length, href, text: match[1].replace(/[),.;!?]+$/g, "") };
}

function wwwUrlAt(
  text: string,
  from: number,
): { end: number; href: string; text: string } | null {
  if (from > 0 && /[A-Za-z0-9/_-]/i.test(text[from - 1] ?? "")) {
    return null;
  }
  const slice = text.slice(from);
  const match = slice.match(/^(www\.[^\s<>]+)/i);
  if (!match?.[1] || match[0] === undefined) {
    return null;
  }
  const href = safeHttpHref(`https://${match[1]}`);
  if (!href) {
    return null;
  }
  return {
    end: from + match[0].length,
    href,
    text: match[1].replace(/[),.;!?]+$/g, ""),
  };
}

function nextPlainEnd(text: string, from: number): number {
  const slice = text.slice(from);
  const indexes: number[] = [];
  const star = slice.indexOf("*");
  if (star >= 0) {
    indexes.push(star);
  }
  const labeled = slice.search(/[^\s<]+\s+<(https?:\/\/)/i);
  if (labeled >= 0) {
    indexes.push(labeled);
  }
  const angle = slice.search(/<(https?:\/\/)/i);
  if (angle >= 0) {
    indexes.push(angle);
  }
  const http = slice.search(/https?:\/\//i);
  if (http >= 0) {
    indexes.push(http);
  }
  const www = slice.search(/(^|[^A-Za-z0-9/_-])www\./i);
  if (www >= 0) {
    const at = slice[www] === "w" ? www : www + 1;
    indexes.push(at);
  }
  if (indexes.length === 0) {
    return text.length;
  }
  return from + Math.min(...indexes);
}

function parseGmailInline(text: string, italic: boolean): GmailInlineRun[] {
  const runs: GmailInlineRun[] = [];
  let index = 0;
  while (index < text.length) {
    const starLink = starLinkedUrlAt(text, index);
    if (starLink) {
      runs.push({ text: starLink.label, href: starLink.href, italic: true });
      index = starLink.end;
      continue;
    }
    if (text[index] === "*") {
      const close = text.indexOf("*", index + 1);
      if (close > index + 1) {
        runs.push(
          ...parseGmailInline(text.slice(index + 1, close).trimEnd(), true),
        );
        index = close + 1;
        continue;
      }
    }
    const labeled = labeledUrlAt(text, index);
    if (labeled) {
      runs.push({
        text: labeled.label,
        href: labeled.href,
        italic,
      });
      index = labeled.end;
      continue;
    }
    const angle = angleUrlAt(text, index);
    if (angle) {
      runs.push({
        text: angle.text,
        href: angle.href,
        italic: italic && !looksLikeUrlText(angle.text),
      });
      index = angle.end;
      continue;
    }
    const bare = bareUrlAt(text, index);
    if (bare) {
      runs.push({
        text: bare.text,
        href: bare.href,
        italic: italic && !looksLikeUrlText(bare.text),
      });
      index = bare.end;
      continue;
    }
    const www = wwwUrlAt(text, index);
    if (www) {
      runs.push({
        text: www.text,
        href: www.href,
        italic: italic && !looksLikeUrlText(www.text),
      });
      index = www.end;
      continue;
    }
    const end = nextPlainEnd(text, index + 1);
    runs.push({ text: text.slice(index, end), italic });
    index = end;
  }
  return coalesceRuns(runs);
}

export function gmailDisplayLines(body: string): GmailDisplayLine[] {
  const spaced = spaceGmailPlaintext(body);
  if (spaced.trim().length === 0) {
    return [];
  }
  const rawLines = spaced.split("\n");
  let signatureAt = -1;
  for (let index = 0; index < rawLines.length; index += 1) {
    if (isSignatureDash(rawLines[index] ?? "")) {
      signatureAt = index;
      break;
    }
  }
  return rawLines.map((line, index) => {
    if (line.trim().length === 0) {
      return { kind: "blank", runs: [] };
    }
    if (signatureAt >= 0 && index === signatureAt) {
      return {
        kind: "delimiter",
        runs: [{ text: "--", italic: false }],
      };
    }
    const parsed = parseGmailInline(line, false);
    if (signatureAt >= 0 && index > signatureAt) {
      const urlOnly = isUrlOnlyRuns(parsed);
      return {
        kind: "signature",
        runs: parsed.map((run) => ({
          ...run,
          italic: urlOnly ? false : true,
        })),
      };
    }
    return { kind: "body", runs: parsed };
  });
}
