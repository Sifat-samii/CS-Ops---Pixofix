export type GmailHistoryRecord = {
  messageId: string;
  threadId: string;
};

export type GmailMessage = {
  id: string;
  threadId: string;
  subject: string;
  from: { name?: string; email: string };
  to: string[];
  textBody: string;
  htmlBody?: string;
  inReplyTo?: string;
  references?: string;
  sentAt: Date;
  attachments: Array<{
    filename: string;
    mimeType: string;
    sizeBytes: number;
    data: Buffer;
  }>;
};

export type SentReply = {
  messageId: string;
  threadId: string;
};

export interface GmailAdapter {
  listHistory(startHistoryId: string): Promise<{
    records: GmailHistoryRecord[];
    latestHistoryId: string;
    requiresFullSync: boolean;
  }>;
  getMessage(messageId: string): Promise<GmailMessage>;
  sendReply(input: {
    threadId: string;
    subject: string;
    to: string[];
    textBody: string;
    htmlBody?: string;
    inReplyTo?: string;
    references?: string;
  }): Promise<SentReply>;
  renewWatch(): Promise<{ historyId: string; expiration: Date }>;
}

export type PubSubPushPayload = {
  message: {
    data: string;
    messageId: string;
  };
};
