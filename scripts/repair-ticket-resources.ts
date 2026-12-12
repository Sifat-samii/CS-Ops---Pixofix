import "dotenv/config";
import { parseArgs } from "node:util";

import { getPrismaClient } from "../lib/prisma";
import { repairTicketEmailResources } from "../lib/tickets/server/repair-email-resources";

const { values } = parseArgs({ options: { apply: { type: "boolean", default: false }, ticket: { type: "string" }, after: { type: "string" }, "batch-size": { type: "string", default: "20" }, batches: { type: "string" }, help: { type: "boolean", short: "h" } } });
if (values.help) {
  console.log("pnpm tickets:repair-resources [--apply] [--ticket ID] [--after CURSOR] [--batch-size 20] [--batches N]\nDefaults to dry-run. Requires outbound email OFF. Reads Gmail manifests only; preserves messages and stored files. Each batch reports the cursor to resume after it.");
} else {
  const prisma = getPrismaClient();
  let afterId = values.after;
  let batch = 0;
  let stopping = false;
  const maxBatches = values.batches === undefined ? Infinity : Number(values.batches);
  if (!(maxBatches > 0 && (maxBatches === Infinity || Number.isInteger(maxBatches)))) throw new Error("Batches must be a positive integer");
  process.once("SIGINT", () => { stopping = true; });
  console.log(JSON.stringify({ mode: values.apply ? "apply" : "dry-run", outboundEmail: "must remain off" }));
  try {
    do {
      const report = await repairTicketEmailResources(prisma, { apply: values.apply, ticketId: values.ticket, afterId, batchSize: Number(values["batch-size"]), onProgress: (ticketId, progress) => console.log(JSON.stringify({ ticketId, processedTickets: progress.processedTickets, updatedAttachments: progress.updatedAttachments, unavailableMessages: progress.unavailableMessages })) });
      batch += 1;
      console.log(JSON.stringify({ batch, ...report }));
      afterId = report.nextCursor ?? undefined;
    } while (afterId && batch < maxBatches && !stopping);
  } finally { await prisma.$disconnect(); }
}
