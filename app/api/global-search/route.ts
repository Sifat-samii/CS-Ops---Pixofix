import { NextResponse } from "next/server";

import { requireUser } from "../../../lib/auth/guards";
import { getPrismaClient } from "../../../lib/prisma";
import { CLIENT_SUPPORT_WORKSTREAM } from "../../../lib/tickets/domain/workstream";

type Result = {
  id: string;
  category: "Page" | "Ticket" | "Client" | "SOP" | "Message" | "Team member";
  title: string;
  subtitle: string;
  href: string;
  status?: string;
  number?: string;
  subject?: string;
  clientName?: string | null;
  requesterName?: string | null;
};

const PAGES = [
  ["Support Desk", "/workspace/support-desk", "dashboard email tickets", "BOTH"],
  ["Ticket Management", "/workspace/tickets", "customer support", "BOTH"],
  ["Internal Messages", "/workspace/messages", "chat channels direct", "BOTH"],
  ["Handover", "/workspace/handover", "shift transfer", "BOTH"],
  ["Current Roster", "/roster/current", "schedule shifts", "BOTH"],
  ["Leave Requests", "/leave/requests", "absence sick casual unpaid", "BOTH"],
  ["Clients", "/clients", "accounts contacts companies", "BOTH"],
  ["SOP Library", "/sop", "procedures knowledge checklist", "BOTH"],
  ["Notifications", "/notifications", "alerts mentions", "BOTH"],
  ["Assignment", "/workspace/assignment", "assign kanban", "ADMIN"],
  ["Attendance", "/attendance", "present absent worked hours", "ADMIN"],
  ["Team Directory", "/team/profile", "employees people profiles", "ADMIN"],
  ["User Management", "/team/user-management", "accounts activate", "ADMIN"],
  ["Analytics", "/analytics", "metrics sla performance", "ADMIN"],
] as const;

export async function GET(request: Request) {
  const actor = await requireUser();
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (query.length < 2) {
    return NextResponse.json({ results: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  const prisma = getPrismaClient();
  const match = { contains: query, mode: "insensitive" as const };
  const [tickets, clients, sops, messages, people] = await Promise.all([
    prisma.ticket.findMany({
      where: {
        workstream: CLIENT_SUPPORT_WORKSTREAM,
        AND: [
          ...(actor.role === "CS_EXECUTIVE"
            ? [
                {
                  OR: [
                    { assignment: { assigneeId: actor.id } },
                    { followers: { some: { userId: actor.id } } },
                  ],
                },
              ]
            : []),
          {
            OR: [{ number: match }, { subject: match }, { customerEmail: match }, { customerName: match }],
          },
        ],
      },
      select: {
        id: true,
        number: true,
        subject: true,
        customerEmail: true,
        customerName: true,
        status: true,
        client: { select: { internalName: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
    prisma.client.findMany({
      where: {
        OR: [
          { internalName: match },
          { companyName: match },
          { country: match },
          { contacts: { some: { OR: [{ name: match }, { email: match }] } } },
        ],
      },
      select: { id: true, internalName: true, companyName: true, country: true },
      orderBy: { internalName: "asc" },
      take: 5,
    }),
    prisma.sopProcedure.findMany({
      where: {
        ...(actor.role === "CS_EXECUTIVE" ? { published: true } : {}),
        OR: [{ code: match }, { title: match }, { description: match }],
      },
      select: { id: true, code: true, title: true, published: true },
      orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      take: 5,
    }),
    prisma.conversationMessage.findMany({
      where: {
        deletedAt: null,
        body: match,
        conversation: { members: { some: { userId: actor.id } } },
      },
      select: {
        id: true,
        conversationId: true,
        body: true,
        conversation: {
          select: {
            type: true,
            name: true,
            members: {
              where: { userId: { not: actor.id } },
              select: { user: { select: { name: true } } },
              take: 1,
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    actor.role === "ADMIN"
      ? prisma.user.findMany({
          where: { OR: [{ name: match }, { employeeId: match }, { email: match }, { designation: match }] },
          select: { id: true, employeeId: true, name: true, designation: true },
          orderBy: { name: "asc" },
          take: 5,
        })
      : Promise.resolve([]),
  ]);

  const needle = query.toLocaleLowerCase();
  const pages: Result[] = PAGES.filter(
    ([label, , keywords, access]) =>
      (access === "BOTH" || actor.role === "ADMIN") &&
      (label + " " + keywords).toLocaleLowerCase().includes(needle),
  ).map(([title, href]) => ({
    id: "page:" + href,
    category: "Page",
    title,
    subtitle: "Open this area",
    href,
  }));

  const results: Result[] = [
    ...pages.slice(0, 5),
    ...tickets.map((ticket) => ({
      id: "ticket:" + ticket.id,
      category: "Ticket" as const,
      title: ticket.number + " - " + ticket.subject,
      subtitle: ticket.customerEmail + " - " + ticket.status.replaceAll("_", " "),
      href: "/workspace/tickets/" + ticket.id,
      status: ticket.status,
      number: ticket.number,
      subject: ticket.subject,
      clientName: ticket.client?.internalName ?? null,
      requesterName: ticket.customerName?.trim() || ticket.customerEmail,
    })),
    ...clients.map((client) => ({
      id: "client:" + client.id,
      category: "Client" as const,
      title: client.companyName || client.internalName,
      subtitle: [client.internalName, client.country].filter(Boolean).join(" - "),
      href: "/clients/" + client.id,
    })),
    ...sops.map((sop) => ({
      id: "sop:" + sop.id,
      category: "SOP" as const,
      title: sop.code + " - " + sop.title,
      subtitle: sop.published ? "Published procedure" : "Draft procedure",
      href: "/sop/" + sop.id,
    })),
    ...messages.map((message) => ({
      id: "message:" + message.id,
      category: "Message" as const,
      title: message.conversation.type === "CHANNEL"
        ? "#" + (message.conversation.name ?? "")
        : (message.conversation.members[0]?.user.name ?? "Direct message"),
      subtitle: snippet(message.body),
      href: "/workspace/messages?c=" + encodeURIComponent(message.conversationId) +
        "&m=" + encodeURIComponent(message.id),
    })),
    ...people.map((person) => ({
      id: "person:" + person.id,
      category: "Team member" as const,
      title: person.name,
      subtitle: person.designation + " ? " + person.employeeId,
      href: "/team/profile/" + encodeURIComponent(person.employeeId),
    })),
  ];

  return NextResponse.json(
    { results: results.slice(0, 30) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

function snippet(value: string) {
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length > 100 ? compact.slice(0, 97) + "..." : compact;
}
