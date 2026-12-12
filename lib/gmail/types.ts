export type GmailHistoryRecord = {
  messageId: string;
  threadId: string;
};

export type GmailAttachmentManifest = {
  filename: string;
  mimeType: string;
  sizeBytes: number;
  gmailPartId?: string;
  contentId?: string;
  contentDisposition?: string;
};

export type GmailMessageManifest = {
  id: string;
  threadId: string;
  subject: string;
  from: { name?: string; email: string };
  to: string[];
  cc: string[];
  textBody: string;
  htmlBody?: string;
  inReplyTo?: string;
  references?: string;
  sentAt: Date;
  attachments: GmailAttachmentManifest[];
};

export type GmailMessage = Omit<GmailMessageManifest, "attachments"> & {
  attachments: Array<GmailAttachmentManifest & { data: Buffer }>;
};

export type SentReply = {
  messageId: string;
  threadId: string;
};

export type GmailOutboundAttachment = {
  filename: string;
  mimeType: string;
  data: Buffer;
};

export interface GmailAdapter {
  listHistory(startHistoryId: string): Promise<{
    records: GmailHistoryRecord[];
    latestHistoryId: string;
    requiresFullSync: boolean;
  }>;
  listMessagesSince(since: Date): Promise<GmailHistoryRecord[]>;
  getMessage(messageId: string): Promise<GmailMessage>;
  getMessageManifest(messageId: string): Promise<GmailMessageManifest>;
  sendReply(input: {
    threadId: string;
    subject: string;
    to: string[];
    cc?: string[];
    textBody: string;
    htmlBody?: string;
    inReplyTo?: string;
    references?: string;
    attachments?: GmailOutboundAttachment[];
  }): Promise<SentReply>;
  renewWatch(): Promise<{ historyId: string; expiration: Date }>;
}

export type PubSubPushPayload = {
  message: {
    data: string;
    messageId: string;
  };
};
