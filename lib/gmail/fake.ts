import type { GmailAdapter, GmailMessage } from "./types";

export class FakeGmailAdapter implements GmailAdapter {
  messages = new Map<string, GmailMessage>();
  sent: GmailMessage[] = [];
  requiresFullSync = false;
  latestHistoryId = "100";

  seed(message: GmailMessage) {
    this.messages.set(message.id, message);
  }

  async listHistory(startHistoryId: string) {
    if (this.requiresFullSync) {
      return {
        records: [],
        latestHistoryId: this.latestHistoryId,
        requiresFullSync: true,
      };
    }
    const records = [...this.messages.values()]
      .filter((message) => message.id > startHistoryId)
      .map((message) => ({
        messageId: message.id,
        threadId: message.threadId,
      }));
    return {
      records,
      latestHistoryId: this.latestHistoryId,
      requiresFullSync: false,
    };
  }

  async getMessage(messageId: string) {
    const message = this.messages.get(messageId);
    if (!message) {
      throw new Error(`Unknown Gmail message ${messageId}`);
    }
    return message;
  }

  async sendReply(input: {
    threadId: string;
    subject: string;
    to: string[];
    textBody: string;
    htmlBody?: string;
    inReplyTo?: string;
    references?: string;
  }) {
    const messageId = `out-${this.sent.length + 1}`;
    this.sent.push({
      id: messageId,
      threadId: input.threadId,
      subject: input.subject,
      from: { email: "support@pixofix.test" },
      to: input.to,
      textBody: input.textBody,
      htmlBody: input.htmlBody,
      inReplyTo: input.inReplyTo,
      references: input.references,
      sentAt: new Date(),
      attachments: [],
    });
    return { messageId, threadId: input.threadId };
  }

  async renewWatch() {
    return {
      historyId: this.latestHistoryId,
      expiration: new Date(Date.now() + 24 * 60 * 60 * 1000),
    };
  }
}
