import { mailboxPurpose } from "./mailbox-purpose";

export const TICKET_WORKSTREAMS = ["CLIENT_SUPPORT", "ORDER_DESK"] as const;

export type TicketWorkstream = (typeof TICKET_WORKSTREAMS)[number];

/**
 * Client support is the `support@pixofix.com` conversation stream.
 * Order desk is the internal `cs.datadesh` / portal stream. Both appear on
 * Support Desk and Ticket Views; auto-assign still drains client support only.
 */
export const CLIENT_SUPPORT_WORKSTREAM: TicketWorkstream = "CLIENT_SUPPORT";
export const ORDER_DESK_WORKSTREAM: TicketWorkstream = "ORDER_DESK";

export function workstreamForMailbox(address: string): TicketWorkstream {
  return mailboxPurpose(address) === "PORTAL"
    ? ORDER_DESK_WORKSTREAM
    : CLIENT_SUPPORT_WORKSTREAM;
}
