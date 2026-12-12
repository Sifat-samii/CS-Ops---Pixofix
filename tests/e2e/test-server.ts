import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";

import argon2 from "argon2";
import { PGliteServer, pushMigrations } from "prisma-pglite-bridge";

import { MemoryAntivirus } from "../../lib/antivirus/memory";
import { ingestAttachment } from "../../lib/attachments/pipeline";
import { isoWeekFromDate, weekBoundsContaining } from "../../lib/hr/calendar";
import { notifyUser } from "../../lib/notifications/server/notification-service";
import { assignDedupeKey } from "../../lib/notifications/domain/dedupe-keys";
import { createPrismaClient } from "../../lib/prisma";
import { BASE_SHIFTS } from "../../lib/roster/domain/base-shifts";
import { liveShiftWindows } from "../../lib/roster/domain/shift-clock";
import { ensureDefaultShifts } from "../../lib/roster/server/roster-service";
import { getObjectStore } from "../../lib/storage/factory";
import { seedSopProcedures } from "../../lib/sop/server/sop-seed";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";
import {
  E2E_ADMIN_EMPLOYEE_ID,
  E2E_BUSY_EMPLOYEE_ID,
  E2E_EXECUTIVE_EMPLOYEE_ID,
  E2E_FORCE_CHANGE_EMPLOYEE_ID,
  E2E_HANDOVER_INCOMING_EMPLOYEE_ID,
  E2E_HANDOVER_OUTGOING_EMPLOYEE_ID,
  E2E_PASSWORD,
} from "./test-credentials";

const server = new PGliteServer();
const databaseUrl = await server.listen();
await pushMigrations(server.pglite, { migrationsPath: "prisma/migrations" });

const prisma = createPrismaClient(databaseUrl);
const passwordHash = await argon2.hash(E2E_PASSWORD, {
  type: argon2.argon2id,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 4,
});

await prisma.user.createMany({
  data: [
    {
      id: "e2e-admin",
      employeeId: E2E_ADMIN_EMPLOYEE_ID,
      name: "E2E Admin",
      designation: "Administrator",
      role: "ADMIN",
      accountStatus: "ACTIVE",
    },
    {
      id: "e2e-executive",
      employeeId: E2E_EXECUTIVE_EMPLOYEE_ID,
      name: "E2E Executive",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
    {
      id: "e2e-force-change",
      employeeId: E2E_FORCE_CHANGE_EMPLOYEE_ID,
      name: "E2E Password Change",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
      mustChangePassword: true,
    },
    {
      id: "e2e-busy",
      employeeId: E2E_BUSY_EMPLOYEE_ID,
      name: "E2E Busy Executive",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
    {
      id: "e2e-handover-outgoing",
      employeeId: E2E_HANDOVER_OUTGOING_EMPLOYEE_ID,
      name: "E2E Outgoing Executive",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
    {
      id: "e2e-handover-incoming",
      employeeId: E2E_HANDOVER_INCOMING_EMPLOYEE_ID,
      name: "E2E Incoming Executive",
      designation: "CS Executive",
      role: "CS_EXECUTIVE",
      accountStatus: "ACTIVE",
    },
  ],
});
await prisma.credential.createMany({
  data: [
    { userId: "e2e-admin", passwordHash },
    { userId: "e2e-executive", passwordHash },
    { userId: "e2e-force-change", passwordHash },
    { userId: "e2e-busy", passwordHash },
    { userId: "e2e-handover-outgoing", passwordHash },
    { userId: "e2e-handover-incoming", passwordHash },
  ],
});

await prisma.leaveRequest.createMany({
  data: [
    {
      id: "e2e-leave-history-own",
      userId: "e2e-executive",
      leaveType: "CASUAL",
      startDate: new Date("2026-08-01T00:00:00.000Z"),
      endDate: new Date("2026-08-01T00:00:00.000Z"),
      reason: "Historical own request",
      status: "REJECTED",
    },
    {
      id: "e2e-leave-history-other",
      userId: "e2e-force-change",
      leaveType: "SICK",
      startDate: new Date("2026-08-02T00:00:00.000Z"),
      endDate: new Date("2026-08-02T00:00:00.000Z"),
      reason: "Historical other request",
      status: "REJECTED",
    },
  ],
});

const mailbox = await prisma.emailMailbox.create({
  data: { address: "support@pixofix.test", googleUserId: "g-e2e" },
});
const portalMailbox = await prisma.emailMailbox.create({
  data: { address: "orderdata@pixofix.test", googleUserId: "g-e2e-portal" },
});
const unassigned = await ingestInboundEmail(prisma, {
  mailboxId: mailbox.id,
  gmailThreadId: "th-unassigned",
  gmailMessageId: "m-unassigned",
  subject: "VPN access request",
  customerEmail: "ada@example.com",
  fromAddress: "ada@example.com",
  toAddresses: ["support@pixofix.test"],
  textBody: "I cannot connect to the office VPN.",
  sentAt: new Date("2026-08-16T00:00:00.000Z"),
});
const assigned = await ingestInboundEmail(prisma, {
  mailboxId: mailbox.id,
  gmailThreadId: "th-assigned",
  gmailMessageId: "m-assigned",
  subject: "Invoice copy",
  customerEmail: "ben@example.com",
  fromAddress: "ben@example.com",
  toAddresses: ["support@pixofix.test"],
  textBody: `Please send the latest invoice.

--
Aimée Martin
*Book a meeting with me Here <https://calendly.com/aimee-vintage-threads/> *
*Studio Operations Manager*
*https://vintage-threads.com <https://vintage-threads.com/>*`,
  sentAt: new Date("2026-08-16T00:05:00.000Z"),
});
await ingestInboundEmail(prisma, {
  mailboxId: mailbox.id,
  gmailThreadId: "th-assignable",
  gmailMessageId: "m-assignable",
  subject: "Printer jam",
  customerEmail: "cara@example.com",
  fromAddress: "cara@example.com",
  toAddresses: ["support@pixofix.test"],
  textBody: "The office printer is jammed.",
  sentAt: new Date("2026-08-16T00:10:00.000Z"),
});
// Owned by the bulk-edit spec only, so mutating it cannot disturb other tests.
await ingestInboundEmail(prisma, {
  mailboxId: mailbox.id,
  gmailThreadId: "th-bulk",
  gmailMessageId: "m-bulk",
  subject: "Bulk edit sample",
  customerEmail: "dana@example.com",
  fromAddress: "dana@example.com",
  toAddresses: ["support@pixofix.test"],
  textBody: "A ticket reserved for bulk-edit coverage.",
  sentAt: new Date("2026-08-16T00:15:00.000Z"),
});
for (let index = 0; index < 26; index += 1) {
  await ingestInboundEmail(prisma, {
    mailboxId: mailbox.id,
    gmailThreadId: `th-unassigned-page-${index}`,
    gmailMessageId: `m-unassigned-page-${index}`,
    subject: `Unassigned pagination ${index + 1}`,
    customerEmail: `pager-${index + 1}@example.com`,
    fromAddress: `pager-${index + 1}@example.com`,
    toAddresses: ["support@pixofix.test"],
    textBody: "Seeded row for Ticket Views pagination coverage.",
    sentAt: new Date("2026-08-15T00:00:00.000Z"),
  });
}
await ingestInboundEmail(prisma, {
  mailboxId: portalMailbox.id,
  gmailThreadId: "th-order-desk",
  gmailMessageId: "m-order-desk",
  subject: "Order desk seed ticket",
  customerEmail: "orderdesk@example.com",
  fromAddress: "orderdesk@example.com",
  toAddresses: ["orderdata@pixofix.test"],
  textBody: "Portal mail for Support Desk and Ticket Views.",
  sentAt: new Date("2026-08-15T00:30:00.000Z"),
});
await ingestInboundEmail(prisma, {
  mailboxId: mailbox.id,
  gmailThreadId: "th-noise-ooo",
  gmailMessageId: "m-noise-ooo",
  subject: "Out of office",
  customerEmail: "ooo@example.com",
  fromAddress: "ooo@example.com",
  toAddresses: ["support@pixofix.test"],
  textBody: "I am out of the office.",
  autoSubmitted: "auto-replied",
  sentAt: new Date("2026-08-15T00:45:00.000Z"),
});
await prisma.ticketAssignment.create({
  data: {
    ticketId: assigned.ticket.id,
    assigneeId: "e2e-executive",
    source: "ADMIN",
  },
});
await prisma.ticket.update({
  where: { id: assigned.ticket.id },
  data: { status: "OPEN", category: "REVISION" },
});
const handoverTicket = await ingestInboundEmail(prisma, {
  mailboxId: mailbox.id,
  gmailThreadId: "th-handover",
  gmailMessageId: "m-handover",
  subject: "Handover acceptance test",
  customerEmail: "handover@example.com",
  fromAddress: "handover@example.com",
  toAddresses: ["support@pixofix.test"],
  textBody: "This ticket must move only after acknowledgment.",
  sentAt: new Date(),
});
await prisma.ticketAssignment.create({
  data: {
    ticketId: handoverTicket.ticket.id,
    assigneeId: "e2e-handover-outgoing",
    source: "ADMIN",
  },
});
await prisma.ticket.update({
  where: { id: handoverTicket.ticket.id },
  data: { status: "OPEN" },
});

const handoverNow = new Date();
const live = liveShiftWindows([...BASE_SHIFTS], handoverNow);
const currentWindow = live.current[0];
const incomingWindow = live.next[0];
if (!currentWindow || !incomingWindow) {
  throw new Error("No E2E current or next shift found.");
}
const incomingWorkDate = incomingWindow.workDate;
const incomingWeekBounds = weekBoundsContaining(incomingWorkDate);
const incomingIsoWeek = isoWeekFromDate(incomingWorkDate);
await ensureDefaultShifts(prisma);
const incomingWeek = await prisma.rosterWeek.create({
  data: {
    ...incomingWeekBounds,
    ...incomingIsoWeek,
    status: "PUBLISHED",
    createdById: "e2e-admin",
    publishedAt: handoverNow,
  },
});
await prisma.rosterSlot.create({
  data: {
    rosterWeekId: incomingWeek.id,
    userId: "e2e-handover-incoming",
    shiftId: incomingWindow.shiftId,
    workDate: incomingWorkDate,
  },
});
const currentWorkDate = currentWindow.workDate;
const currentWeekBounds = weekBoundsContaining(currentWorkDate);
let currentRosterWeekId = incomingWeek.id;
if (
  incomingWeekBounds.weekStart.getTime() !== currentWeekBounds.weekStart.getTime()
) {
  const currentIsoWeek = isoWeekFromDate(currentWorkDate);
  const currentWeek = await prisma.rosterWeek.create({
    data: {
      ...currentWeekBounds,
      ...currentIsoWeek,
      status: "PUBLISHED",
      createdById: "e2e-admin",
      publishedAt: handoverNow,
    },
  });
  currentRosterWeekId = currentWeek.id;
}
await prisma.rosterSlot.create({
  data: {
    rosterWeekId: currentRosterWeekId,
    userId: "e2e-busy",
    shiftId: currentWindow.shiftId,
    workDate: currentWorkDate,
  },
});
await prisma.rosterSlot.create({
  data: {
    rosterWeekId: currentRosterWeekId,
    userId: "e2e-handover-outgoing",
    shiftId: currentWindow.shiftId,
    workDate: currentWorkDate,
  },
});
await prisma.attendanceDay.create({
  data: {
    userId: "e2e-busy",
    workDate: currentWorkDate,
    status: "PRESENT",
    source: "AUTO",
    clockInAt: handoverNow,
  },
});
await prisma.availabilityInterval.create({
  data: {
    userId: "e2e-busy",
    workDate: currentWorkDate,
    status: "BUSY",
    startedAt: handoverNow,
  },
});
await prisma.attendanceDay.create({
  data: {
    userId: "e2e-handover-outgoing",
    workDate: currentWorkDate,
    status: "PRESENT",
    source: "AUTO",
    clockInAt: handoverNow,
  },
});
await prisma.availabilityInterval.create({
  data: {
    userId: "e2e-handover-outgoing",
    workDate: currentWorkDate,
    status: "BUSY",
    startedAt: handoverNow,
  },
});
await notifyUser(prisma, {
  userId: "e2e-executive",
  ticketId: assigned.ticket.id,
  title: "Ticket assigned to you",
  body: `${assigned.ticket.number}: Invoice copy`,
  dedupeKey: assignDedupeKey(assigned.ticket.id, "e2e-executive"),
});
await prisma.aiInsight.create({
  data: {
    ticketId: assigned.ticket.id,
    model: "qwen3:8b",
    status: "FAILED",
  },
});
const inbound = await prisma.ticketMessage.findFirstOrThrow({
  where: { ticketId: assigned.ticket.id, gmailMessageId: "m-assigned" },
});
await ingestAttachment(
  prisma,
  getObjectStore(),
  new MemoryAntivirus("CLEAN"),
  {
    ticketId: assigned.ticket.id,
    mailboxId: mailbox.id,
    messageId: inbound.id,
    fileName: "invoice.png",
    mimeType: "image/png",
    body: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  },
);
await ingestAttachment(
  prisma,
  getObjectStore(),
  new MemoryAntivirus("INFECTED"),
  {
    ticketId: assigned.ticket.id,
    mailboxId: mailbox.id,
    fileName: "payload.pdf",
    mimeType: "application/pdf",
    body: Buffer.from("infected"),
  },
);

// Dedicated resource-panel fixture: all messages are stored directly and no mail is sent.
await prisma.ticket.create({
  data: {
    id: "e2e-resource-ticket",
    number: "S-900001",
    mailboxId: mailbox.id,
    gmailThreadId: "th-email-resources",
    subject: "Email resource panel sample",
    customerEmail: "resources@example.com",
    slaPolicyId: assigned.ticket.slaPolicyId,
    firstResponseDueAt: new Date("2026-11-05T00:00:00.000Z"),
    resolutionDueAt: new Date("2026-11-06T00:00:00.000Z"),
  },
});
const resourceUrl = "https://files.example.com/review?token=client-secret&version=2";
await prisma.ticket.create({
  data: {
    id: "e2e-resource-empty", number: "S-900002", mailboxId: mailbox.id,
    gmailThreadId: "th-email-resources-empty", subject: "Empty resource panel sample",
    customerEmail: "empty-resources@example.com", slaPolicyId: assigned.ticket.slaPolicyId,
    firstResponseDueAt: new Date("2026-11-05T00:00:00.000Z"),
    resolutionDueAt: new Date("2026-11-06T00:00:00.000Z"),
  },
});
await prisma.ticketMessage.createMany({
  data: [
    {
      id: "e2e-resource-inbound",
      ticketId: "e2e-resource-ticket",
      gmailMessageId: "m-resource-inbound",
      direction: "INBOUND",
      fromAddress: "resources@example.com",
      toAddresses: [mailbox.address],
      subject: "Email resource panel sample",
      textBody: `Please review the screenshot and reference: ${resourceUrl}`,
      htmlBody: `<p>Please review the screenshot and <a href="${resourceUrl.replaceAll("&", "&amp;")}">Client reference</a>.</p><img src="cid:body-screenshot" alt="Screenshot"><div class="gmail_signature"><img src="cid:signature-logo" alt="Company logo"><a href="https://signature.example.com">Company website</a></div>`,
      sentAt: new Date("2026-11-03T08:00:00.000Z"),
    },
    {
      id: "e2e-resource-second-inbound",
      ticketId: "e2e-resource-ticket",
      gmailMessageId: "m-resource-second-inbound",
      direction: "INBOUND",
      fromAddress: "reviewer@example.com",
      toAddresses: [mailbox.address],
      subject: "Email resource panel sample",
      textBody: `The same reference: ${resourceUrl}`,
      htmlBody: `<a href="${resourceUrl.replaceAll("&", "&amp;")}">Client reference</a>`,
      sentAt: new Date("2026-11-03T09:00:00.000Z"),
    },
    {
      id: "e2e-resource-outbound",
      ticketId: "e2e-resource-ticket",
      gmailMessageId: "m-resource-outbound",
      direction: "OUTBOUND",
      delivery: "HELD",
      fromAddress: mailbox.address,
      toAddresses: ["resources@example.com"],
      subject: "Email resource panel sample",
      textBody: "Review our proof at https://proof.example.com/work?token=held-proof",
      htmlBody: '<a href="https://proof.example.com/work?token=held-proof">Our proof</a>',
      sentAt: new Date("2026-11-03T10:00:00.000Z"),
    },
    {
      id: "e2e-resource-note",
      ticketId: "e2e-resource-ticket",
      gmailMessageId: "m-resource-note",
      direction: "INTERNAL",
      fromAddress: mailbox.address,
      toAddresses: [],
      subject: "Email resource panel sample",
      textBody: "Internal note only https://internal.example.com/private",
      sentAt: new Date("2026-11-03T11:00:00.000Z"),
    },
  ],
});
const resourcePng = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXZkAAAAASUVORK5CYII=", "base64");
for (const file of [
  { messageId: "e2e-resource-inbound", fileName: "body-screenshot.png", mimeType: "image/png", contentId: "<body-screenshot>", emailResourceKind: "UNKNOWN" as const, body: resourcePng },
  { messageId: "e2e-resource-inbound", fileName: "gmail-signature-logo.png", mimeType: "image/png", contentId: "<signature-logo>", emailResourceKind: "UNKNOWN" as const, body: resourcePng },
  { messageId: "e2e-resource-outbound", fileName: "held-proof.pdf", mimeType: "application/pdf", body: Buffer.from("%PDF-1.4 held proof fixture") },
  { messageId: "e2e-resource-note", fileName: "internal-only.pdf", mimeType: "application/pdf", body: Buffer.from("%PDF-1.4 internal fixture") },
  { fileName: "older-unverified.pdf", mimeType: "application/pdf", emailResourceKind: "UNKNOWN" as const, body: Buffer.from("%PDF-1.4 historical fixture") },
]) {
  await ingestAttachment(prisma, getObjectStore(), new MemoryAntivirus("CLEAN"), {
    ticketId: "e2e-resource-ticket", mailboxId: mailbox.id, ...file,
  });
}
await ingestAttachment(prisma, getObjectStore(), new MemoryAntivirus("INFECTED"), {
  ticketId: "e2e-resource-ticket", mailboxId: mailbox.id, messageId: "e2e-resource-inbound",
  fileName: "blocked-resource.pdf", mimeType: "application/pdf", body: Buffer.from("infected resource fixture"),
});
await prisma.client.create({
  data: {
    id: "e2e-client-bg",
    internalName: "BG",
    companyName: "Birdy Grey",
    country: "USA",
    timeZone: "PST",
    houseAccount: false,
    contacts: {
      create: [
        {
          name: "Eve O'Connor",
          email: "eve.oconnor@birdygrey.com",
          kind: "POC",
          sortOrder: 0,
        },
        {
          email: "danielle@pixofix.com",
          kind: "INTERNAL",
          sortOrder: 1,
        },
      ],
    },
  },
});
await prisma.ticket.update({
  where: { id: assigned.ticket.id },
  data: { clientId: "e2e-client-bg" },
});
await prisma.client.create({
  data: {
    id: "e2e-client-hunny",
    internalName: "Hunny",
    country: "UK",
    houseAccount: false,
  },
});
await seedSopProcedures(prisma);
void unassigned;
await prisma.$disconnect();

const e2ePort = process.env.E2E_PORT ?? "3000";
const next = spawn(
  process.execPath,
  [
    resolve("node_modules/next/dist/bin/next"),
    "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    e2ePort,
  ],
  {
    env: {
      ...process.env,
      APP_DATABASE_URL: databaseUrl,
      AUTH_RATE_LIMIT_SECRET: randomBytes(32).toString("base64url"),
      AUTH_SECRET: randomBytes(32).toString("base64url"),
      AUTH_TRUST_HOST: "true",
      AUTH_URL: `http://127.0.0.1:${e2ePort}`,
      PLAYWRIGHT: "1",
      OUTBOUND_EMAIL_ENABLED: "false",
      PORT: e2ePort,
      NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      PGLITE_BRIDGE_QUERY_TRAIL: "0",
    },
    stdio: "inherit",
  },
);

let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await stopNext();
  await Promise.race([
    server.close(),
    new Promise<void>((resolveClose) => setTimeout(resolveClose, 5_000)),
  ]);
}

async function stopNext() {
  if (!next.pid) return;
  if (process.platform !== "win32") {
    next.kill("SIGTERM");
    return;
  }
  await new Promise<void>((resolveStop) => {
    const taskkill = spawn(
      "taskkill",
      ["/pid", String(next.pid), "/T", "/F"],
      { stdio: "ignore", windowsHide: true },
    );
    taskkill.once("exit", () => resolveStop());
    taskkill.once("error", () => resolveStop());
  });
}

process.once("SIGINT", () => void close().finally(() => process.exit(0)));
process.once("SIGTERM", () => void close().finally(() => process.exit(0)));
next.once("exit", (code) => {
  if (closing) return;
  void close().finally(() => process.exit(code ?? 1));
});
