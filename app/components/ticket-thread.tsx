"use client";

import { ChevronDown, ChevronUp, LockKeyhole, Mail } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { conversationCcForDisplay } from "../../lib/tickets/domain/conversation-cc";
import {
  gmailDisplayLines,
  type GmailInlineRun,
  splitVisibleEmail,
} from "../../lib/tickets/domain/email-body";
import { MessagesFormattedBody } from "./messages-formatted-body";
import { TicketAttachmentChip } from "./ticket-attachment-chip";
import { TicketReplySignature } from "./ticket-reply-signature";

const INBOX_BODY =
  "space-y-2 text-sm leading-5 text-text-primary";
const INBOUND_LETTER =
  "text-sm leading-5 text-[#222222] [font-family:Arial,Helvetica,sans-serif]";
const GMAIL_LINK = "text-[#1155cc] underline";
const GMAIL_SIGNATURE = "text-[#5e5e5e]";

type ThreadAttachment = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  scanStatus: string;
};

type ThreadMessage = {
  id: string;
  direction: "INBOUND" | "OUTBOUND" | "INTERNAL";
  delivery?: "SENT" | "HELD";
  fromAddress: string;
  toAddresses: string[];
  ccAddresses: string[];
  subject: string;
  textBody: string;
  sentAt: string;
  createdBy: { name: string; designation: string } | null;
  attachments: ThreadAttachment[];
};

function MessageAttachmentList({ attachments }: { attachments: ThreadAttachment[] }) {
  if (attachments.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col items-start">
      {attachments.map((attachment) => (
        <TicketAttachmentChip attachment={attachment} key={attachment.id} />
      ))}
    </div>
  );
}

function formatSentAt(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(new Date(value));
}

function GmailInboundRun({ run }: { run: GmailInlineRun }) {
  const italicClass = run.italic ? "italic" : "not-italic";
  if (run.href) {
    return (
      <a
        className={`${GMAIL_LINK} ${italicClass} break-words`}
        href={run.href}
        rel="noreferrer"
        target="_blank"
      >
        {run.text}
      </a>
    );
  }
  return <span className={italicClass}>{run.text}</span>;
}

function InboundPlaintext({ body }: { body: string }) {
  const lines = gmailDisplayLines(body);
  if (lines.length === 0) {
    return (
      <p className={`whitespace-pre-wrap break-words ${INBOX_BODY}`}>
        (No plain-text email content)
      </p>
    );
  }
  return (
    <div className={INBOUND_LETTER}>
      {lines.map((line, index) => {
        if (line.kind === "blank") {
          return <div aria-hidden className="h-5" key={index} />;
        }
        const signatureTone =
          line.kind === "signature" || line.kind === "delimiter"
            ? GMAIL_SIGNATURE
            : "";
        return (
          <p
            className={`m-0 whitespace-pre-wrap break-words ${signatureTone}`}
            key={index}
          >
            {line.runs.map((run, runIndex) => (
              <GmailInboundRun key={runIndex} run={run} />
            ))}
          </p>
        );
      })}
    </div>
  );
}

function MessageBubble({
  mailboxAddress,
  message,
}: {
  mailboxAddress: string;
  message: ThreadMessage;
}) {
  const [expanded, setExpanded] = useState(false);
  const { message: visible, signature } = splitVisibleEmail(
    message.textBody,
    message.direction,
  );
  const isLong = visible.length > 1_000;
  const visibleBody =
    isLong && !expanded ? `${visible.slice(0, 1_000).trimEnd()}…` : visible;
  const headingId = `ticket-message-${message.id}`;
  const cc = conversationCcForDisplay(message.ccAddresses, mailboxAddress);
  const isInbound = message.direction === "INBOUND";
  const isOutbound = message.direction === "OUTBOUND";
  const isHeld = isOutbound && message.delivery === "HELD";
  const senderLabel =
    isOutbound && message.createdBy
      ? message.createdBy.name
      : message.fromAddress;

  if (message.direction === "INTERNAL") {
    return (
      <article
        aria-labelledby={headingId}
        className="mx-auto w-full max-w-3xl rounded-xl border border-warning/35 bg-warning/[0.08] px-3 py-2.5 shadow-[0_1px_3px_rgb(15_23_42_/_0.06)]"
      >
        <header className="flex flex-nowrap items-center justify-between gap-2 text-[11px] leading-4">
          <div className="flex min-w-0 items-center gap-1.5 text-muted">
            <LockKeyhole aria-hidden className="shrink-0 text-warning" size={12} />
            <h3 className="truncate font-semibold text-text-primary" id={headingId}>
              Internal note
            </h3>
          </div>
          <time
            className="shrink-0 font-medium tabular-nums text-text-primary/70"
            dateTime={message.sentAt}
          >
            {formatSentAt(message.sentAt)}
          </time>
        </header>
        <div className="mt-1.5">
          <MessagesFormattedBody
            body={visible || "(Empty note)"}
            className={INBOX_BODY}
          />
        </div>
        <MessageAttachmentList attachments={message.attachments} />
      </article>
    );
  }

  return (
    <article
      aria-labelledby={headingId}
      className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`w-full max-w-[min(100%,48rem)] rounded-xl border px-3 py-2.5 shadow-[0_1px_3px_rgb(15_23_42_/_0.06)] ${
          isHeld
            ? "rounded-br-md border-dashed border-warning/50 bg-warning/[0.06]"
            : isOutbound
              ? "rounded-br-md border-success/25 bg-success/[0.07]"
              : "ticket-inbound-letter rounded-bl-md border-accent/25 bg-[#f6f8ff]"
        }`}
      >
        <header className="flex flex-nowrap items-center justify-between gap-2">
          <h3
            className="min-w-0 truncate text-[11px] font-semibold leading-4 text-text-primary"
            id={headingId}
            title={senderLabel}
          >
            {senderLabel}
          </h3>
          {isHeld ? (
            <span
              className="shrink-0 rounded-md border border-warning/50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-warning"
              title="Outbound email was off when this reply was saved. The client did not receive it."
            >
              Not sent
            </span>
          ) : null}
          <time
            className="shrink-0 text-[11px] font-medium leading-4 tabular-nums text-text-primary/70"
            dateTime={message.sentAt}
          >
            {formatSentAt(message.sentAt)}
          </time>
        </header>
        {cc.length > 0 ? (
          <p className="mt-1 flex flex-wrap gap-1 text-[11px] text-muted">
            <span className="font-medium">CC</span>
            {cc.slice(0, 3).map((address) => (
              <span
                className="rounded-md bg-hover-fill px-1.5 py-0.5"
                key={address}
              >
                {address}
              </span>
            ))}
            {cc.length > 3 ? <span>+{cc.length - 3}</span> : null}
          </p>
        ) : null}
        <div className="mt-1.5">
          {isInbound ? (
            <InboundPlaintext body={visibleBody} />
          ) : (
            <MessagesFormattedBody
              body={visibleBody || "(No plain-text email content)"}
              className={INBOX_BODY}
            />
          )}
        </div>
        <MessageAttachmentList attachments={message.attachments} />
        {isLong ? (
          <button
            aria-expanded={expanded}
            className="mt-1.5 text-[11px] font-semibold text-accent hover:underline"
            onClick={() => setExpanded((current) => !current)}
            type="button"
          >
            {expanded ? (
              <ChevronUp aria-hidden className="inline" size={12} />
            ) : (
              <ChevronDown aria-hidden className="inline" size={12} />
            )}
            {expanded ? " Collapse" : " Read more"}
          </button>
        ) : null}
        {signature ? (
          <TicketReplySignature
            compact
            designation={signature.designation}
            mailboxAddress={signature.mailboxAddress}
            name={signature.name}
            pronouns={signature.pronouns}
          />
        ) : null}
      </div>
    </article>
  );
}

export function TicketThread({
  mailboxAddress,
  messages,
}: {
  mailboxAddress: string;
  messages: ThreadMessage[];
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const chronological = useMemo(
    () =>
      [...messages].sort(
        (left, right) =>
          new Date(left.sentAt).getTime() - new Date(right.sentAt).getTime(),
      ),
    [messages],
  );

  useEffect(() => {
    const node = scrollerRef.current;
    if (!node) {
      return;
    }
    node.scrollTop = node.scrollHeight;
  }, [chronological]);

  if (messages.length === 0) {
    return (
      <div
        className="ticket-thread-scroller flex h-full min-h-0 items-center justify-center overflow-y-scroll overscroll-contain px-3 py-6"
        ref={scrollerRef}
      >
        <div className="rounded-xl border border-dashed border-border px-6 py-5 text-center">
          <Mail aria-hidden className="mx-auto text-muted" size={20} />
          <p className="mt-2 text-sm font-medium">No messages yet</p>
          <p className="mt-1 text-xs text-muted">
            The conversation will appear here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      aria-label="Ticket messages"
      className="ticket-thread-scroller h-full min-h-0 overflow-y-scroll overscroll-contain"
      ref={scrollerRef}
      tabIndex={0}
    >
      <ol
        aria-label="Conversation, oldest message first"
        className="space-y-2.5 px-3 py-3"
      >
        {chronological.map((message) => (
          <li key={message.id}>
            <MessageBubble mailboxAddress={mailboxAddress} message={message} />
          </li>
        ))}
      </ol>
    </div>
  );
}
