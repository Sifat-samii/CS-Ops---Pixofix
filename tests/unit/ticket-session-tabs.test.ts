import { describe, expect, it } from "vitest";

import {
  parseTicketWorkspaceTabs,
  ticketTabClientName,
  ticketTabFromRow,
  ticketTabPartyName,
  ticketTabRequesterName,
  upsertTicketWorkspaceTab,
} from "../../lib/tickets/domain/ticket-session-tabs";
import type { TicketWorkspaceTab } from "../../lib/tickets/domain/ticket-session-tabs";
import {
  createMemoryHeaderTabStore,
  createMemoryTicketTabStore,
  getTicketWorkspaceTabsServerSnapshot,
} from "../../lib/tickets/domain/ticket-session-tabs-store";

function tab(
  overrides: Partial<TicketWorkspaceTab> & Pick<TicketWorkspaceTab, "id">,
): TicketWorkspaceTab {
  return {
    number: "PXC-1",
    subject: "Need help",
    status: "OPEN",
    clientName: null,
    requesterName: null,
    unreadInbound: false,
    ...overrides,
  };
}

describe("ticket session tabs", () => {
  it("keeps only tabs that have an id, number, status, and subject", () => {
    expect(
      parseTicketWorkspaceTabs([
        {
          id: "a",
          number: "PXC-000001",
          subject: "Printer jam",
          status: "OPEN",
          clientName: "Acme",
          requesterName: "Ada",
        },
        { id: "b", number: "PXC-000002", status: "OPEN", clientName: "Acme" },
        { id: "c", number: "PXC-000003", subject: "   ", status: "NEW" },
        { id: "d" },
      ]),
    ).toEqual([
      {
        id: "a",
        number: "PXC-000001",
        subject: "Printer jam",
        status: "OPEN",
        clientName: "Acme",
        requesterName: "Ada",
        unreadInbound: false,
      },
    ]);
  });

  it("updates an existing tab in place instead of moving it to the end", () => {
    const next = upsertTicketWorkspaceTab(
      [
        tab({ id: "a", status: "NEW" }),
        tab({ id: "b", number: "PXC-2", clientName: "Acme" }),
      ],
      tab({
        id: "a",
        status: "PENDING_CUSTOMER",
        clientName: "Acme",
        requesterName: "Ada",
      }),
    );

    expect(next.map((entry) => entry.id)).toEqual(["a", "b"]);
    expect(next[0]).toEqual(
      tab({
        id: "a",
        status: "PENDING_CUSTOMER",
        clientName: "Acme",
        requesterName: "Ada",
      }),
    );
  });

  it("appends a new tab", () => {
    const next = upsertTicketWorkspaceTab(
      [tab({ id: "a" })],
      tab({ id: "b", number: "PXC-2", status: "NEW" }),
    );
    expect(next.map((entry) => entry.id)).toEqual(["a", "b"]);
  });

  it("uses the linked client name only, not the requester", () => {
    expect(ticketTabClientName({ clientName: " House " })).toBe("House");
    expect(ticketTabClientName({ clientName: null })).toBe(null);
    expect(ticketTabClientName({ clientName: "  " })).toBe(null);
  });

  it("uses the customer name, then the customer email, as requester", () => {
    expect(
      ticketTabRequesterName({
        customerName: " Ada Lovelace ",
        customerEmail: "ada@example.com",
      }),
    ).toBe("Ada Lovelace");
    expect(
      ticketTabRequesterName({
        customerName: null,
        customerEmail: "ada@example.com",
      }),
    ).toBe("ada@example.com");
    expect(
      ticketTabRequesterName({ customerName: "  ", customerEmail: "  " }),
    ).toBe(null);
  });

  it("copies subject, client, and requester from a list row", () => {
    expect(
      ticketTabFromRow({
        id: "t1",
        number: "PXC-9",
        subject: " Invoice copy ",
        status: "OPEN",
        clientName: "BG",
        customerName: "Ben",
        customerEmail: "ben@example.com",
      }),
    ).toEqual({
      id: "t1",
      number: "PXC-9",
      subject: "Invoice copy",
      status: "OPEN",
      clientName: "BG",
      requesterName: "Ben",
      unreadInbound: false,
    });
  });

  it("copies unread inbound from a list row", () => {
    expect(
      ticketTabFromRow({
        id: "t1",
        number: "PXC-9",
        subject: "Invoice copy",
        status: "OPEN",
        unreadInbound: true,
      }).unreadInbound,
    ).toBe(true);
  });

  it("labels a tab with the client, or the requester when there is no account", () => {
    expect(
      ticketTabPartyName({ clientName: "BG", requesterName: "Ben" }),
    ).toBe("BG");
    expect(
      ticketTabPartyName({ clientName: null, requesterName: "Ben" }),
    ).toBe("Ben");
    expect(
      ticketTabPartyName({ clientName: null, requesterName: null }),
    ).toBe(null);
  });

  it("keeps an unread flag from stored tabs", () => {
    expect(
      parseTicketWorkspaceTabs([
        {
          id: "a",
          number: "PXC-000001",
          subject: "Printer jam",
          status: "OPEN",
          unreadInbound: true,
        },
      ])[0]?.unreadInbound,
    ).toBe(true);
  });

  it("uses an empty list as the SSR hydration snapshot", () => {
    expect(getTicketWorkspaceTabsServerSnapshot()).toBe("[]");
    expect(parseTicketWorkspaceTabs(JSON.parse(getTicketWorkspaceTabsServerSnapshot()))).toEqual(
      [],
    );
  });

  it("remembers and upserts tabs through the in-memory adapter", () => {
    const store = createMemoryTicketTabStore([tab({ id: "a", status: "NEW" })]);
    let ticks = 0;
    store.subscribe(() => {
      ticks += 1;
    });
    store.write(
      upsertTicketWorkspaceTab(
        store.read(),
        tab({ id: "a", status: "OPEN", subject: "Updated" }),
      ),
    );
    expect(store.read()).toEqual([
      tab({ id: "a", status: "OPEN", subject: "Updated" }),
    ]);
    expect(ticks).toBe(1);
    expect(JSON.parse(store.snapshot())[0]?.id).toBe("a");
    expect(store.serverSnapshot()).toBe("[]");
  });

  it("keeps the header tab in an in-memory adapter", () => {
    const header = createMemoryHeaderTabStore();
    const current = tab({ id: "live", number: "S-9" });
    header.set(current);
    expect(header.get()).toEqual(current);
    expect(header.snapshot()).toEqual(current);
    expect(header.serverSnapshot()).toBeNull();
    header.set(null);
    expect(header.get()).toBeNull();
  });
});
