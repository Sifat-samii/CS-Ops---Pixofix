import type {
  PrismaClient,
  SopStepPriority,
} from "../../../generated/prisma/client";

type SeedStep = {
  title: string;
  description: string;
  actionItem?: string;
  appPath?: string;
  priority?: SopStepPriority;
};

type SeedProcedure = {
  code: string;
  title: string;
  description: string;
  roleTag: string;
  categoryTag: string | null;
  ruleText: string;
  sortOrder: number;
  scenarios: Array<{ name: string; steps: SeedStep[] }>;
};

export const CS_OPS_SOP_SEED: SeedProcedure[] = [
  {
    code: "SOP-CS-01",
    title: "New ticket intake",
    description: "Acknowledge new ticket work and establish clear ownership.",
    roleTag: "CS Executive",
    categoryTag: "NEW_ORDER",
    ruleText:
      "If you confirm a client deadline on the ticket, you own follow-through until the ticket is CLOSED or an incoming executive has Accepted a handover that includes it.",
    sortOrder: 1,
    scenarios: [
      {
        name: "On ticket arrival",
        steps: [
          {
            title: "Open Support Desk → My Tickets / Unassigned",
            description:
              "Open Support Desk. Read the newest unassigned or assigned thread in full. Do not skim.",
            appPath: "/workspace/support-desk",
          },
          {
            title: "Confirm ticket identity",
            description:
              "Check customer email, subject, category, mailbox (Client vs Portal). If the client directory match is missing, leave it and continue — do not invent a client.",
          },
          {
            title: "Claim or confirm assignment",
            description:
              "If unassigned and you will work it, use Claim. If Admin assigned it, it is already on My Tickets.",
            appPath: "/workspace/support-desk",
          },
        ],
      },
      {
        name: "First response",
        steps: [
          {
            title: "Draft the acknowledgment",
            description:
              "Use First response / Insert suggested reply if present. Edit in the reply box. Never send AI text unreviewed.",
          },
          {
            title: "Send reply",
            description:
              "Click Send reply so Gmail sends as this ticket’s mailbox. A ticket without first response is not acknowledged.",
            priority: "CRITICAL",
          },
          {
            title: "Do not promise a time yet",
            description:
              "If the client asked for a deadline, wait until you can set client due from a real commitment. Vague “soon” is not a confirmation.",
          },
        ],
      },
      {
        name: "Timeline and ownership",
        steps: [
          {
            title: "Set client due when confirmed",
            description:
              "After you know a real time, record it on the ticket. Specific time only.",
          },
          {
            title: "Internal note if blocked",
            description:
              "If you need production or operations input, add an internal note and/or message the colleague in Messages. Keep CS Ops as the system of record.",
            appPath: "/workspace/messages",
          },
          {
            title: "Move work forward",
            description:
              "Keep status Open while you are working it. Keep it assigned to you until CLOSED or handed off with acknowledgment.",
          },
        ],
      },
    ],
  },
  {
    code: "SOP-CS-02",
    title: "Delivery and close",
    description: "Deliver before the commitment and close completed work.",
    roleTag: "CS Executive",
    categoryTag: "REVISION",
    ruleText:
      "The job is done only when the client has received files or an answer via Send reply and the ticket is CLOSED (or handed off and Accepted). RESOLVED is not sign-off-complete.",
    sortOrder: 2,
    scenarios: [
      {
        name: "Before the deadline",
        steps: [
          {
            title: "Filter My Tickets by due / SLA",
            description:
              "On Support Desk and ticket detail, watch SLA chips and client due. Check at shift start and one hour before a confirmed due.",
            appPath: "/workspace/support-desk",
          },
          {
            title: "Chase blockers internally",
            description:
              "If work is stuck, use an internal note and Messages. Do not wait for the deadline to pass.",
            appPath: "/workspace/messages",
          },
          {
            title: "Warn the client before the deadline",
            description:
              "If delivery will miss, Send reply with a specific new time before the original due passes.",
          },
        ],
      },
      {
        name: "Delivering",
        steps: [
          {
            title: "Verify files on the ticket",
            description:
              "Attachments marked CLEAN and file links must match what the client sent or requested.",
          },
          {
            title: "Send delivery reply immediately",
            description:
              "Send reply with links or attachments. Do not leave processed work sitting on My Tickets.",
            priority: "CRITICAL",
          },
          {
            title: "Set RESOLVED only after delivery",
            description:
              "Resolve only after the client has the delivery. If the client asks for revision on a Solved ticket, keep or reopen the same ticket. If the ticket is already Closed, work the follow-up ticket on that thread.",
          },
        ],
      },
      {
        name: "Close",
        steps: [
          {
            title: "Close the ticket",
            description: "Set status CLOSED when the thread is finished.",
          },
          {
            title: "Revision is still this ticket",
            description:
              "Inbound revision on the same Gmail thread stays on this ticket while it is not Closed. A Closed ticket gets a follow-up instead. Log the new ask in an internal note if needed.",
          },
        ],
      },
    ],
  },
  {
    code: "SOP-CS-03",
    title: "Files on tickets",
    description: "Track received and processed files on their ticket.",
    roleTag: "CS Executive",
    categoryTag: "NEW_ORDER",
    ruleText:
      "File count in must match file count out before a delivery reply. Record missing files in an internal note immediately, not after processing.",
    sortOrder: 3,
    scenarios: [
      {
        name: "Receiving files",
        steps: [
          {
            title: "Open ticket assets",
            description:
              "On ticket detail, review attachments and file links. Confirm scan status CLEAN before download.",
          },
          {
            title: "Record gaps",
            description:
              "If files are missing or named incorrectly, add an internal note and reply to the client only when CS must ask them, using human Send reply.",
          },
          {
            title: "Keep status Open",
            description:
              "When production work has started, keep the ticket assigned.",
          },
        ],
      },
      {
        name: "After processing",
        steps: [
          {
            title: "Upload or link processed files on the same ticket",
            description:
              "Keep the ticket record complete instead of leaving processed files only in an external store.",
          },
          {
            title: "Notify if you are not the assignee",
            description:
              "Use Messages or an internal note so the assignee can Send reply.",
            appPath: "/workspace/messages",
            priority: "CRITICAL",
          },
          {
            title: "Assignee sends the client delivery",
            description:
              "Only the human assignee, or whoever holds the ticket, sends the client email.",
          },
        ],
      },
    ],
  },
  {
    code: "SOP-CS-04",
    title: "Shift handover in CS Ops",
    description: "Transfer open work safely between rostered shifts.",
    roleTag: "All CS executives",
    categoryTag: null,
    ruleText:
      "You cannot sign off until every assigned actionable ticket is CLOSED or included in a handover the incoming executive has Accepted. Submitting a handover is not enough.",
    sortOrder: 4,
    scenarios: [
      {
        name: "Before leaving (outgoing)",
        steps: [
          {
            title: "Review Support Desk → My Tickets",
            description:
              "Every actionable non-closed ticket must be finished or selected for handover.",
            appPath: "/workspace/support-desk",
          },
          {
            title: "Open Handover",
            description:
              "Select any other active CS executive in Employee (published shift tag when rostered; unrostered people stay selectable). Fill completed, needs action, urgent, and client commitments.",
            appPath: "/workspace/handover",
          },
          {
            title: "Submit and wait",
            description:
              "Waiting for acknowledgment means tickets stay on My Tickets until Accept.",
            appPath: "/workspace/handover",
            priority: "CRITICAL",
          },
          {
            title: "Do not sign off yet",
            description:
              "Sign off stays blocked until Accept or until you close everything. If declined, fix and resubmit or close the tickets.",
          },
          {
            title: "Cancel only if you will finish the work yourself",
            description:
              "Cancel a pending handover if you are staying on or Admin will reassign.",
          },
        ],
      },
      {
        name: "On arrival (incoming)",
        steps: [
          {
            title: "Open Handover inbox first",
            description:
              "Before taking new unassigned tickets, read pending handovers addressed to you.",
            appPath: "/workspace/handover",
          },
          {
            title: "Accept or Decline",
            description:
              "Accept takes assignment. Decline with a reason returns the batch to the sender.",
            appPath: "/workspace/handover",
            priority: "CRITICAL",
          },
          {
            title: "Work handed-off tickets first",
            description:
              "Oldest open or soonest client due first. Then take unassigned work if capacity allows.",
            appPath: "/workspace/support-desk",
          },
        ],
      },
    ],
  },
];

export async function seedSopProcedures(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    for (const procedure of CS_OPS_SOP_SEED) {
      const scenarios = procedure.scenarios.map((scenario, scenarioIndex) => ({
        name: scenario.name,
        sortOrder: scenarioIndex,
        steps: {
          create: scenario.steps.map((step, stepIndex) => ({
            title: step.title,
            description: step.description,
            actionItem: step.actionItem ?? "I confirm this step is complete.",
            appPath: step.appPath ?? null,
            priority: step.priority ?? "NORMAL",
            sortOrder: stepIndex,
          })),
        },
      }));
      await transaction.sopProcedure.upsert({
        where: { code: procedure.code },
        create: {
          code: procedure.code,
          title: procedure.title,
          description: procedure.description,
          roleTag: procedure.roleTag,
          categoryTag: procedure.categoryTag,
          clientTag: null,
          ruleText: procedure.ruleText,
          published: true,
          sortOrder: procedure.sortOrder,
          scenarios: { create: scenarios },
        },
        update: {
          title: procedure.title,
          description: procedure.description,
          roleTag: procedure.roleTag,
          categoryTag: procedure.categoryTag,
          clientTag: null,
          ruleText: procedure.ruleText,
          published: true,
          sortOrder: procedure.sortOrder,
          scenarios: { deleteMany: {}, create: scenarios },
        },
      });
    }
  });
}
