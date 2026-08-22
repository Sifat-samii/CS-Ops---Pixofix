export type TextFormatKind =
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "link"
  | "bulletList"
  | "orderedList"
  | "blockquote";

export const INLINE_FORMAT_MARKERS: Record<
  "bold" | "italic" | "underline" | "strike",
  { before: string; after: string; placeholder: string }
> = {
  bold: { before: "*", after: "*", placeholder: "bold" },
  italic: { before: "_", after: "_", placeholder: "italic" },
  underline: { before: "+", after: "+", placeholder: "underline" },
  strike: { before: "~", after: "~", placeholder: "strikethrough" },
};

export function lineRange(value: string, start: number, end: number) {
  const lineStart = value.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
  const nextBreak = value.indexOf("\n", end);
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  return { lineStart, lineEnd };
}

export function applyInlineFormat(
  value: string,
  start: number,
  end: number,
  before: string,
  after: string,
  placeholder: string,
): { value: string; selectionStart: number; selectionEnd: number } {
  const selected = value.slice(start, end);
  const inner = selected.length > 0 ? selected : placeholder;
  const next =
    value.slice(0, start) + before + inner + after + value.slice(end);
  const selectionStart = start + before.length;
  const selectionEnd = selectionStart + inner.length;
  return { value: next, selectionStart, selectionEnd };
}

export function applyLinePrefix(
  value: string,
  start: number,
  end: number,
  prefixForLine: (index: number, line: string) => string,
): { value: string; selectionStart: number; selectionEnd: number } {
  const { lineStart, lineEnd } = lineRange(value, start, end);
  const block = value.slice(lineStart, lineEnd);
  const lines = block.split("\n");
  const prefixed = lines
    .map((line, index) => {
      if (line.trim().length === 0) {
        return line;
      }
      const prefix = prefixForLine(index, line);
      if (line.startsWith(prefix)) {
        return line;
      }
      return `${prefix}${line}`;
    })
    .join("\n");
  const next = value.slice(0, lineStart) + prefixed + value.slice(lineEnd);
  return {
    value: next,
    selectionStart: lineStart,
    selectionEnd: lineStart + prefixed.length,
  };
}

export function applyLinkFormat(
  value: string,
  start: number,
  end: number,
  url: string,
  label: string,
): { value: string; selectionStart: number; selectionEnd: number } {
  const trimmedUrl = url.trim();
  const trimmedLabel = label.trim();
  if (trimmedUrl.length === 0) {
    return { value, selectionStart: start, selectionEnd: end };
  }
  const text = trimmedLabel.length > 0 ? trimmedLabel : trimmedUrl;
  const token = `<${trimmedUrl}|${text}>`;
  const next = value.slice(0, start) + token + value.slice(end);
  return {
    value: next,
    selectionStart: start + token.length,
    selectionEnd: start + token.length,
  };
}

export function applyTextFormat(
  kind: TextFormatKind,
  value: string,
  start: number,
  end: number,
  link?: { url: string; label: string },
): { value: string; selectionStart: number; selectionEnd: number } {
  switch (kind) {
    case "bold":
      return applyInlineFormat(
        value,
        start,
        end,
        INLINE_FORMAT_MARKERS.bold.before,
        INLINE_FORMAT_MARKERS.bold.after,
        INLINE_FORMAT_MARKERS.bold.placeholder,
      );
    case "italic":
      return applyInlineFormat(
        value,
        start,
        end,
        INLINE_FORMAT_MARKERS.italic.before,
        INLINE_FORMAT_MARKERS.italic.after,
        INLINE_FORMAT_MARKERS.italic.placeholder,
      );
    case "underline":
      return applyInlineFormat(
        value,
        start,
        end,
        INLINE_FORMAT_MARKERS.underline.before,
        INLINE_FORMAT_MARKERS.underline.after,
        INLINE_FORMAT_MARKERS.underline.placeholder,
      );
    case "strike":
      return applyInlineFormat(
        value,
        start,
        end,
        INLINE_FORMAT_MARKERS.strike.before,
        INLINE_FORMAT_MARKERS.strike.after,
        INLINE_FORMAT_MARKERS.strike.placeholder,
      );
    case "link":
      return applyLinkFormat(
        value,
        start,
        end,
        link?.url ?? "",
        link?.label ?? value.slice(start, end),
      );
    case "bulletList":
      return applyLinePrefix(value, start, end, () => "- ");
    case "orderedList":
      return applyLinePrefix(value, start, end, (index) => `${index + 1}. `);
    case "blockquote":
      return applyLinePrefix(value, start, end, () => "> ");
    default:
      return { value, selectionStart: start, selectionEnd: end };
  }
}

export type MessageBodyBlock =
  | { type: "paragraph"; lines: string[] }
  | { type: "quote"; lines: string[] }
  | { type: "bullet"; items: string[] }
  | { type: "ordered"; items: string[] };

const ORDERED_LINE = /^(\d+)\.\s+(.*)$/;

export function splitMessageBodyBlocks(body: string): MessageBodyBlock[] {
  const lines = body.split("\n");
  const blocks: MessageBodyBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (line.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (index < lines.length && (lines[index] ?? "").startsWith("> ")) {
        quoteLines.push((lines[index] ?? "").slice(2));
        index += 1;
      }
      blocks.push({ type: "quote", lines: quoteLines });
      continue;
    }
    if (line.startsWith("- ")) {
      const items: string[] = [];
      while (index < lines.length && (lines[index] ?? "").startsWith("- ")) {
        items.push((lines[index] ?? "").slice(2));
        index += 1;
      }
      blocks.push({ type: "bullet", items });
      continue;
    }
    const ordered = ORDERED_LINE.exec(line);
    if (ordered) {
      const items: string[] = [ordered[2] ?? ""];
      index += 1;
      while (index < lines.length) {
        const next = ORDERED_LINE.exec(lines[index] ?? "");
        if (!next) {
          break;
        }
        items.push(next[2] ?? "");
        index += 1;
      }
      blocks.push({ type: "ordered", items });
      continue;
    }
    const paragraphLines: string[] = [];
    while (index < lines.length) {
      const current = lines[index] ?? "";
      if (
        current.startsWith("> ") ||
        current.startsWith("- ") ||
        ORDERED_LINE.test(current)
      ) {
        break;
      }
      paragraphLines.push(current);
      index += 1;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: "paragraph", lines: paragraphLines });
    }
  }

  return blocks.length > 0 ? blocks : [{ type: "paragraph", lines: [""] }];
}
