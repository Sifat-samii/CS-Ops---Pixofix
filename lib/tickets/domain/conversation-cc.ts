export const MAX_CONVERSATION_CC = 20;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function replyAllCc(input: {
  mailboxAddress: string;
  customerEmail: string;
  toAddresses: readonly string[];
  ccAddresses: readonly string[];
}): string[] {
  const mailbox = normalizeEmail(input.mailboxAddress);
  const customer = normalizeEmail(input.customerEmail);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const address of [...input.toAddresses, ...input.ccAddresses]) {
    const trimmed = address.trim();
    const key = normalizeEmail(trimmed);
    if (!key || key === mailbox || key === customer || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
  }
  return result.slice(0, MAX_CONVERSATION_CC);
}

export function conversationCcForDisplay(
  ccAddresses: readonly string[],
  mailboxAddress: string,
): string[] {
  const mailbox = normalizeEmail(mailboxAddress);
  return ccAddresses.filter((address) => normalizeEmail(address) !== mailbox);
}

export function normalizeConversationCc(input: {
  addresses: readonly string[];
  mailboxAddress: string;
  customerEmail: string;
}): string[] {
  const mailbox = normalizeEmail(input.mailboxAddress);
  const customer = normalizeEmail(input.customerEmail);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const address of input.addresses) {
    const trimmed = address.trim();
    if (!trimmed) {
      continue;
    }
    if (!EMAIL_PATTERN.test(trimmed)) {
      throw new Error("Enter a valid email address for CC");
    }
    const key = normalizeEmail(trimmed);
    if (key === mailbox) {
      throw new Error("CC cannot include the sending mailbox");
    }
    if (key === customer) {
      throw new Error("The customer is already on To");
    }
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
  }
  if (result.length > MAX_CONVERSATION_CC) {
    throw new Error(`A reply can CC at most ${MAX_CONVERSATION_CC} addresses`);
  }
  return result;
}
