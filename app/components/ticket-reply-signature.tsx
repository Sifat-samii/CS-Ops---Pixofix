import {
  PIXOFIX_BOOK,
  PIXOFIX_FACEBOOK,
  PIXOFIX_LINKEDIN,
  PIXOFIX_SITE,
} from "../../lib/tickets/domain/reply-signature";

export function TicketReplySignature({
  compact = false,
  designation,
  mailboxAddress,
  name,
  pronouns = null,
}: {
  compact?: boolean;
  designation: string;
  mailboxAddress: string;
  name: string;
  pronouns?: string | null;
}) {
  return (
    <div
      className={`text-text-primary ${
        compact
          ? "mt-1 text-[11px] leading-4"
          : "mt-3 text-[13px] leading-[1.45]"
      }`}
    >
      <span
        aria-hidden
        className={`grid place-items-center rounded-full border-2 border-text-primary ${
          compact ? "mb-1 size-4" : "mb-2.5 size-7"
        }`}
      >
        <span className={compact ? "size-1 rounded-[1px] bg-text-primary" : "size-2.5 rounded-[2px] bg-text-primary"} />
      </span>
      <p className="font-bold">
        {name}
        {pronouns ? (
          <span className="font-normal text-muted"> ({pronouns})</span>
        ) : null}
      </p>
      <p className="italic text-muted">{designation}</p>
      <p className={compact ? "mt-0.5" : "mt-2"}>
        <a className="text-accent hover:underline" href={`mailto:${mailboxAddress}`}>
          {mailboxAddress}
        </a>
        {" | "}
        <a
          className="text-accent hover:underline"
          href={PIXOFIX_SITE}
          rel="noreferrer"
          target="_blank"
        >
          pixofix.com
        </a>
      </p>
      <div
        aria-hidden
        className={
          compact
            ? "my-1 h-px w-24 bg-text-primary"
            : "my-2.5 h-px w-28 bg-text-primary"
        }
      />
      <p className="font-bold tracking-wide">pixofix</p>
      <p className={compact ? "mt-0.5" : "mt-2"}>
        <a
          className="text-accent hover:underline"
          href={PIXOFIX_FACEBOOK}
          rel="noreferrer"
          target="_blank"
        >
          Facebook
        </a>
        {" · "}
        <a
          className="text-accent hover:underline"
          href={PIXOFIX_LINKEDIN}
          rel="noreferrer"
          target="_blank"
        >
          LinkedIn
        </a>
        {" · "}
        <a
          className="text-accent hover:underline"
          href={PIXOFIX_SITE}
          rel="noreferrer"
          target="_blank"
        >
          Web
        </a>
      </p>
      <p className={compact ? "mt-0.5 italic text-muted" : "mt-2 italic text-muted"}>
        <a
          className="text-accent underline"
          href={PIXOFIX_BOOK}
          rel="noreferrer"
          target="_blank"
        >
          Book a call
        </a>{" "}
        & transform your product content
      </p>
    </div>
  );
}
