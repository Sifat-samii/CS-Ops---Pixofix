import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";

import argon2 from "argon2";
import { PGliteServer, pushMigrations } from "prisma-pglite-bridge";

import { MemoryAntivirus } from "../../lib/antivirus/memory";
import { ingestAttachment } from "../../lib/attachments/pipeline";
import { notifyUser } from "../../lib/notifications/server/notification-service";
import { assignDedupeKey } from "../../lib/notifications/domain/dedupe-keys";
import { createPrismaClient } from "../../lib/prisma";
import { MemoryObjectStore } from "../../lib/storage/memory";
import { ingestInboundEmail } from "../../lib/tickets/server/ticket-service";
import {
  E2E_ADMIN_EMPLOYEE_ID,
  E2E_BUSY_EMPLOYEE_ID,
  E2E_EXECUTIVE_EMPLOYEE_ID,
  E2E_FORCE_CHANGE_EMPLOYEE_ID,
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
  ],
});
await prisma.credential.createMany({
  data: [
    { userId: "e2e-admin", passwordHash },
    { userId: "e2e-executive", passwordHash },
    { userId: "e2e-force-change", passwordHash },
    { userId: "e2e-busy", passwordHash },
  ],
});

const workDate = new Date("2026-08-16T00:00:00.000Z");
const presentAt = new Date("2026-08-16T00:00:00.000Z");
await prisma.attendanceDay.create({
  data: {
    userId: "e2e-busy",
    workDate,
    status: "PRESENT",
    source: "AUTO",
    clockInAt: presentAt,
  },
});
await prisma.availabilityInterval.create({
  data: {
    userId: "e2e-busy",
    workDate,
    status: "BUSY",
    startedAt: presentAt,
  },
});
const mailbox = await prisma.emailMailbox.create({
  data: { address: "support@pixofix.test", googleUserId: "g-e2e" },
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
  textBody: "Please send the latest invoice.",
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
await prisma.ticketAssignment.create({
  data: {
    ticketId: assigned.ticket.id,
    assigneeId: "e2e-executive",
    source: "ADMIN",
  },
});
await prisma.ticket.update({
  where: { id: assigned.ticket.id },
  data: { status: "OPEN" },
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
await ingestAttachment(
  prisma,
  new MemoryObjectStore(),
  new MemoryAntivirus("INFECTED"),
  {
    ticketId: assigned.ticket.id,
    mailboxId: mailbox.id,
    fileName: "payload.pdf",
    mimeType: "application/pdf",
    body: Buffer.from("infected"),
  },
);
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
