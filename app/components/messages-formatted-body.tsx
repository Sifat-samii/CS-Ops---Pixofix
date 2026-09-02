import type { ReactNode } from "react";

import {
  isSafeMessageLink,
  splitMessageBodyBlocks,
} from "../../lib/messages/domain/formatting";

const INLINE_TOKEN =
  /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|\+[^+\n]+\+|<[^|>\s]+\|[^>]+>|https?:\/\/\S+|@[a-zA-Z0-9._-]+)/g;

function parseInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = INLINE_TOKEN.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index));
    }
    const token = match[1] ?? "";
    if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <strong key={`${keyPrefix}-b-${key}`}>{token.slice(1, -1)}</strong>,
      );
    } else if (token.startsWith("_") && token.endsWith("_")) {
      nodes.push(<em key={`${keyPrefix}-i-${key}`}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith("~") && token.endsWith("~")) {
      nodes.push(
        <span className="line-through" key={`${keyPrefix}-s-${key}`}>
          {token.slice(1, -1)}
        </span>,
      );
    } else if (token.startsWith("+") && token.endsWith("+")) {
      nodes.push(
        <span className="underline" key={`${keyPrefix}-u-${key}`}>
          {token.slice(1, -1)}
        </span>,
      );
    } else if (token.startsWith("<") && token.includes("|")) {
      const pipe = token.indexOf("|");
      const url = token.slice(1, pipe);
      const label = token.slice(pipe + 1, -1);
      nodes.push(
        isSafeMessageLink(url) ? (
          <a
            className="font-medium text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
            href={url}
            key={`${keyPrefix}-l-${key}`}
            rel="noreferrer"
            target="_blank"
          >
            {label}
          </a>
        ) : (
          label
        ),
      );
    } else if (token.startsWith("@")) {
      nodes.push(
        <span
          className="rounded-[3px] bg-accent/20 px-1 py-px font-medium text-accent"
          key={`${keyPrefix}-m-${key}`}
        >
          {token}
        </span>,
      );
    } else {
      nodes.push(
        <a
          className="font-medium text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
          href={token}
          key={`${keyPrefix}-a-${key}`}
          rel="noreferrer"
          target="_blank"
        >
          {token}
        </a>,
      );
    }
    key += 1;
    last = match.index + token.length;
  }
  if (last < text.length) {
    nodes.push(text.slice(last));
  }
  return nodes.length > 0 ? nodes : [text];
}

export function MessagesFormattedBody({
  body,
  className = "space-y-2 text-[15px] leading-relaxed text-text-primary/95",
}: {
  body: string;
  className?: string;
}) {
  const blocks = splitMessageBodyBlocks(body);
  return (
    <div className={className}>
      {blocks.map((block, blockIndex) => {
        const key = `block-${blockIndex}`;
        if (block.type === "quote") {
          return (
            <blockquote
              className="border-l-2 border-accent/45 pl-3 text-muted"
              key={key}
            >
              {block.lines.map((line, lineIndex) => (
                <p className="whitespace-pre-wrap" key={`${key}-q-${lineIndex}`}>
                  {parseInline(line, `${key}-q-${lineIndex}`)}
                </p>
              ))}
            </blockquote>
          );
        }
        if (block.type === "bullet") {
          return (
            <ul className="list-disc space-y-1 pl-5" key={key}>
              {block.items.map((item, itemIndex) => (
                <li className="whitespace-pre-wrap" key={`${key}-b-${itemIndex}`}>
                  {parseInline(item, `${key}-b-${itemIndex}`)}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "ordered") {
          return (
            <ol className="list-decimal space-y-1 pl-5" key={key}>
              {block.items.map((item, itemIndex) => (
                <li className="whitespace-pre-wrap" key={`${key}-o-${itemIndex}`}>
                  {parseInline(item, `${key}-o-${itemIndex}`)}
                </li>
              ))}
            </ol>
          );
        }
        return (
          <div key={key}>
            {block.lines.map((line, lineIndex) => (
              <p className="whitespace-pre-wrap" key={`${key}-p-${lineIndex}`}>
                {parseInline(line, `${key}-p-${lineIndex}`)}
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** @deprecated use MessagesFormattedBody */
export function linkifyBody(body: string): ReactNode[] {
  return parseInline(body, "legacy");
}
