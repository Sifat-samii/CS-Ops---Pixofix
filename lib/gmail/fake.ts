import type { GmailAdapter, GmailMessage } from "./types";

export class FakeGmailAdapter implements GmailAdapter {
  messages = new Map<string, GmailMessage>();
  sent: GmailMessage[] = [];
  requiresFullSync = false;
  latestHistoryId = "100";
  readonly deletedHistoryRecords: Array<{ messageId: string; threadId: string }> = [];
  readonly failGetMessageIds = new Set<string>();
  readonly omitFromHistoryIds = new Set<string>();

  seed(message: GmailMessage) {
    this.messages.set(message.id, message);
  }

  seedDeleted(messageId: string, threadId: string) {
    this.deletedHistoryRecords.push({ messageId, threadId });
  }

  async listHistory(startHistoryId: string) {
    if (this.requiresFullSync) {
      return {
        records: [],
        latestHistoryId: this.latestHistoryId,
        requiresFullSync: true,
      };
    }
    const records = [
      ...[...this.messages.values()]
        .filter(
          (message) =>
            message.id > startHistoryId &&
            !this.omitFromHistoryIds.has(message.id),
        )
        .map((message) => ({
          messageId: message.id,
          threadId: message.threadId,
        })),
      ...this.deletedHistoryRecords,
    ];
    return {
      records,
      latestHistoryId: this.latestHistoryId,
      requiresFullSync: false,
    };
  }

  async listMessagesSince(since: Date) {
    return [...this.messages.values()]
      .filter((message) => message.sentAt >= since)
      .map((message) => ({ messageId: message.id, threadId: message.threadId }));
  }

  async getMessage(messageId: string) {
    if (this.failGetMessageIds.has(messageId)) {
      throw new Error("simulated get failure");
    }
    const message = this.messages.get(messageId);
    if (!message && this.deletedHistoryRecords.some((record) => record.messageId === messageId)) {
      throw Object.assign(new Error("Requested entity was not found."), {
        code: 404,
      });
    }
    if (!message) {
      throw new Error(`Unknown Gmail message ${messageId}`);
    }
    return message;
  }

  async getMessageManifest(messageId: string) {
    const message = await this.getMessage(messageId);
    return {
      ...message,
      attachments: message.attachments.map(({ data, ...metadata }) => {
        void data;
        return metadata;
      }),
    };
  }

  async sendReply(input: {
    threadId: string;
    subject: string;
    to: string[];
    cc?: string[];
    textBody: string;
    htmlBody?: string;
    inReplyTo?: string;
    references?: string;
    attachments?: Array<{
      filename: string;
      mimeType: string;
      data: Buffer;
    }>;
  }) {
    const messageId = `out-${this.sent.length + 1}`;
    this.sent.push({
      id: messageId,
      threadId: input.threadId,
      subject: input.subject,
      from: { email: "support@pixofix.test" },
      to: input.to,
      cc: input.cc ?? [],
      textBody: input.textBody,
      htmlBody: input.htmlBody,
      inReplyTo: input.inReplyTo,
      references: input.references,
      sentAt: new Date(),
      attachments: (input.attachments ?? []).map((attachment) => ({
        filename: attachment.filename,
        mimeType: attachment.mimeType,
        sizeBytes: attachment.data.byteLength,
        data: attachment.data,
      })),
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
