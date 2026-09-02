import { isExcludedSender } from "../../settings/excluded-senders";
import type { IntakeChannel, TicketCategory } from "./category";
import { FILE_LINK_HOSTS } from "./extract-assets";
import { mailboxPurpose } from "./mailbox-purpose";
import { isPlatformNotificationSender } from "./platform-senders";

export type ClassifyInboundInput = {
  mailboxAddress: string;
  fromAddress: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  autoSubmitted?: string;
  excludedSenders?: readonly string[];
  knownClient?: boolean;
};

export type ClassifyInboundResult = {
  category: TicketCategory;
  intakeChannel: IntakeChannel;
  actionable: boolean;
};

function combinedText(input: ClassifyInboundInput): string {
  return [input.subject, input.textBody, input.htmlBody ?? ""].join("\n");
}

function hasFileHostUrl(text: string): boolean {
  const urls = text.match(/https?:\/\/[^\s<>"']+/gi) ?? [];

  return urls.some((candidate) => {
    try {
      const hostname = new URL(candidate).hostname.toLowerCase();
      return FILE_LINK_HOSTS.some(
        (host) => hostname === host || hostname.endsWith(`.${host}`),
      );
    } catch {
      return false;
    }
  });
}

function isOooOrBounce(input: ClassifyInboundInput): boolean {
  const from = input.fromAddress.toLowerCase();
  if (from.includes("mailer-daemon") || from.includes("postmaster")) {
    return true;
  }

  const autoSubmitted = input.autoSubmitted?.toLowerCase() ?? "";
  if (autoSubmitted.includes("auto")) {
    return true;
  }

  const subject = input.subject.toLowerCase();
  return (
    subject.includes("out of office") || subject.includes("automatic reply")
  );
}

function hasFrameIoCommentPayload(input: ClassifyInboundInput): boolean {
  const text = combinedText(input).toLowerCase();
  const from = input.fromAddress.toLowerCase();

  if (from.includes("frame.io") && text.includes("comment")) {
    return true;
  }

  return text.includes("frame.io") && text.includes("comment");
}

function hasMondayItemPayload(input: ClassifyInboundInput): boolean {
  const text = combinedText(input).toLowerCase();
  const from = input.fromAddress.toLowerCase();

  if (!from.includes("monday.com")) {
    return false;
  }

  return text.includes("assigned") && text.includes("item");
}

function isMarketingNoreply(input: ClassifyInboundInput): boolean {
  const from = input.fromAddress.toLowerCase();
  const isNoreply =
    from.includes("noreply") ||
    from.includes("no-reply") ||
    from.includes("no_reply");
  if (!isNoreply) {
    return false;
  }

  const text = combinedText(input).toLowerCase();
  return (
    text.includes("unsubscribe") ||
    text.includes("newsletter") ||
    text.includes("promotional") ||
    text.includes("special offer")
  );
}

function isNonActionableSystemNotification(
  input: ClassifyInboundInput,
): boolean {
  const text = combinedText(input);
  const lower = text.toLowerCase();

  if (hasFileHostUrl(text)) {
    return false;
  }
  if (hasFrameIoCommentPayload(input)) {
    return false;
  }
  if (hasMondayItemPayload(input)) {
    return false;
  }

  if (lower.includes("viewed your file")) {
    return true;
  }
  if (
    lower.includes("downloaded your file") ||
    lower.includes("download receipt")
  ) {
    return true;
  }
  if (isMarketingNoreply(input)) {
    return true;
  }

  return false;
}

function hasRevisionLanguage(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    /\brevis(e|ion|ions)\b/.test(lower) ||
    lower.includes("rework") ||
    lower.includes("changes needed")
  );
}

function hasApprovalLanguage(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes("approv") ||
    lower.includes("ready for review") ||
    lower.includes("sign off")
  );
}

function hasFeedbackLanguage(text: string): boolean {
  const lower = text.toLowerCase();
  return lower.includes("feedback") || lower.includes("your thoughts");
}

export function classifyInboundEmail(
  input: ClassifyInboundInput,
): ClassifyInboundResult {
  if (isExcludedSender(input.fromAddress, input.excludedSenders ?? [])) {
    return {
      category: "SYSTEM_NOTIFICATION",
      intakeChannel: "EMAIL",
      actionable: false,
    };
  }

  if (isOooOrBounce(input)) {
    return {
      category: "OOO_BOUNCE",
      intakeChannel: "EMAIL",
      actionable: false,
    };
  }

  if (isPlatformNotificationSender(input.fromAddress) && !input.knownClient) {
    return {
      category: "SYSTEM_NOTIFICATION",
      intakeChannel: "EMAIL",
      actionable: false,
    };
  }

  if (isNonActionableSystemNotification(input)) {
    return {
      category: "SYSTEM_NOTIFICATION",
      intakeChannel: "EMAIL",
      actionable: false,
    };
  }

  if (mailboxPurpose(input.mailboxAddress) === "PORTAL") {
    return {
      category: "NEW_ORDER",
      intakeChannel: "PORTAL",
      actionable: true,
    };
  }

  const text = combinedText(input);

  if (hasRevisionLanguage(text) || hasFrameIoCommentPayload(input)) {
    return {
      category: "REVISION",
      intakeChannel: "EMAIL",
      actionable: true,
    };
  }

  if (hasApprovalLanguage(text)) {
    return {
      category: "APPROVAL",
      intakeChannel: "EMAIL",
      actionable: true,
    };
  }

  if (hasFeedbackLanguage(text)) {
    return {
      category: "FEEDBACK",
      intakeChannel: "EMAIL",
      actionable: true,
    };
  }

  if (hasMondayItemPayload(input)) {
    return {
      category: "SYSTEM_NOTIFICATION",
      intakeChannel: "EMAIL",
      actionable: true,
    };
  }

  if (hasFileHostUrl(text)) {
    return {
      category: "NEW_ORDER",
      intakeChannel: "EXTERNAL_LINK",
      actionable: true,
    };
  }

  return {
    category: "COMMUNICATION",
    intakeChannel: "EMAIL",
    actionable: true,
  };
}
