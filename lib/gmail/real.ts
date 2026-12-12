import { google } from "googleapis";

import type { GmailOAuthCredentials } from "./credentials";
import { assertOutboundEmailEnabled } from "./outbound-gate";
import {
  parseGmailApiMessage,
  parseGmailApiMessageManifest,
  isGmailApiAttachmentPart,
  type GmailApiMessage,
  type GmailApiPart,
} from "./parse-message";
import type {
  GmailAdapter,
  GmailHistoryRecord,
  GmailOutboundAttachment,
} from "./types";
import { isInvalidHistoryError } from "./watch";

export type GmailHistoryPage = {
  history?: Array<{
    messagesAdded?: Array<{
      message?: { id?: string | null; threadId?: string | null };
    }>;
  }>;
  historyId?: string | null;
  nextPageToken?: string | null;
};

export type GmailApi = {
  listHistory(input: {
    startHistoryId: string;
    pageToken?: string;
  }): Promise<GmailHistoryPage>;
  listMessages(input: {
    query: string;
    pageToken?: string;
  }): Promise<{
    messages?: Array<{ id?: string | null; threadId?: string | null }>;
    nextPageToken?: string | null;
  }>;
  getMessage(messageId: string): Promise<GmailApiMessage>;
  getAttachment(messageId: string, attachmentId: string): Promise<string>;
  sendRaw(
    raw: string,
    threadId: string,
  ): Promise<{ id: string; threadId: string }>;
  watch(
    topicName: string,
  ): Promise<{ historyId: string; expiration: string }>;
};

export function createGmailApi(credentials: GmailOAuthCredentials): GmailApi {
  const auth = new google.auth.OAuth2(
    credentials.clientId,
    credentials.clientSecret,
  );
  auth.setCredentials({ refresh_token: credentials.refreshToken });
  const gmail = google.gmail({ version: "v1", auth });

  return {
    async listHistory({ startHistoryId, pageToken }) {
      const response = await gmail.users.history.list({
        userId: "me",
        startHistoryId,
        pageToken,
        historyTypes: ["messageAdded"],
      });
      return {
        history: response.data.history,
        historyId: response.data.historyId,
        nextPageToken: response.data.nextPageToken,
      };
    },
    async listMessages({ query, pageToken }) {
      const response = await gmail.users.messages.list({
        userId: "me",
        q: query,
        pageToken,
        maxResults: 500,
        includeSpamTrash: true,
      });
      return {
        messages: response.data.messages,
        nextPageToken: response.data.nextPageToken,
      };
    },
    async getMessage(messageId) {
      const response = await gmail.users.messages.get({
        userId: "me",
        id: messageId,
        format: "full",
      });
      return response.data;
    },
    async getAttachment(messageId, attachmentId) {
      const response = await gmail.users.messages.attachments.get({
        userId: "me",
        messageId,
        id: attachmentId,
      });
      return response.data.data ?? "";
    },
    async sendRaw(raw, threadId) {
      assertOutboundEmailEnabled();
      const response = await gmail.users.messages.send({
        userId: "me",
        requestBody: { raw, threadId },
      });
      return {
        id: response.data.id ?? "",
        threadId: response.data.threadId ?? threadId,
      };
    },
    async watch(topicName) {
      const response = await gmail.users.watch({
        userId: "me",
        requestBody: { topicName },
      });
      return {
        historyId: response.data.historyId ?? "",
        expiration: response.data.expiration ?? "",
      };
    },
  };
}

async function hydrateAttachments(
  message: GmailApiMessage,
  api: GmailApi,
): Promise<GmailApiMessage> {
  const messageId = message.id ?? "";
  async function visit(part: GmailApiPart | null | undefined): Promise<void> {
    if (!part) {
      return;
    }
    if (part.parts?.length) {
      for (const child of part.parts) {
        await visit(child);
      }
      return;
    }
    const attachmentId = part.body?.attachmentId;
    if (isGmailApiAttachmentPart(part) && attachmentId && !part.body?.data) {
      const data = await api.getAttachment(messageId, attachmentId);
      part.body = { ...part.body, data };
    }
  }
  await visit(message.payload);
  return message;
}

function encodeBase64Rfc(data: Buffer): string {
  return data.toString("base64").replace(/(.{76})/g, "$1\r\n");
}

function sanitizeMimeFilename(filename: string): string {
  return filename.replace(/[\r\n"]/g, "_").slice(0, 200) || "attachment";
}

function buildTextPart(textBody: string): string {
  return `Content-Type: text/plain; charset="UTF-8"\r\n\r\n${textBody}`;
}

function buildHtmlPart(htmlBody: string): string {
  return `Content-Type: text/html; charset="UTF-8"\r\n\r\n${htmlBody}`;
}

function buildAttachmentPart(attachment: GmailOutboundAttachment): string {
  const filename = sanitizeMimeFilename(attachment.filename);
  const mimeType = attachment.mimeType.replace(/[\r\n]/g, "");
  return [
    `Content-Type: ${mimeType}; name="${filename}"`,
    "Content-Transfer-Encoding: base64",
    `Content-Disposition: attachment; filename="${filename}"`,
    "",
    encodeBase64Rfc(attachment.data),
  ].join("\r\n");
}

function buildRfc822(input: {
  to: string[];
  cc?: string[];
  subject: string;
  textBody: string;
  htmlBody?: string;
  inReplyTo?: string;
  references?: string;
  attachments?: GmailOutboundAttachment[];
}): string {
  const headers = [`To: ${input.to.join(", ")}`, `Subject: ${input.subject}`];
  if (input.cc && input.cc.length > 0) {
    headers.push(`Cc: ${input.cc.join(", ")}`);
  }
  if (input.inReplyTo) {
    headers.push(`In-Reply-To: ${input.inReplyTo}`);
  }
  if (input.references) {
    headers.push(`References: ${input.references}`);
  }
  headers.push("MIME-Version: 1.0");
  const attachments = input.attachments ?? [];
  const alternative = input.htmlBody
    ? `Content-Type: multipart/alternative; boundary="tuuo_cs_ops_alt"\r\n\r\n--tuuo_cs_ops_alt\r\n${buildTextPart(input.textBody)}\r\n--tuuo_cs_ops_alt\r\n${buildHtmlPart(input.htmlBody)}\r\n--tuuo_cs_ops_alt--`
    : `Content-Type: text/plain; charset="UTF-8"\r\n\r\n${input.textBody}`;

  if (attachments.length === 0) {
    if (input.htmlBody) {
      headers.push(
        'Content-Type: multipart/alternative; boundary="tuuo_cs_ops_alt"',
      );
      return `${headers.join("\r\n")}\r\n\r\n--tuuo_cs_ops_alt\r\n${buildTextPart(input.textBody)}\r\n--tuuo_cs_ops_alt\r\n${buildHtmlPart(input.htmlBody)}\r\n--tuuo_cs_ops_alt--\r\n`;
    }
    headers.push('Content-Type: text/plain; charset="UTF-8"');
    return `${headers.join("\r\n")}\r\n\r\n${input.textBody}`;
  }

  const mixed = "tuuo_cs_ops_mixed";
  headers.push(`Content-Type: multipart/mixed; boundary="${mixed}"`);
  const parts = [
    `--${mixed}\r\n${alternative}`,
    ...attachments.map(
      (attachment) => `--${mixed}\r\n${buildAttachmentPart(attachment)}`,
    ),
    `--${mixed}--`,
  ];
  return `${headers.join("\r\n")}\r\n\r\n${parts.join("\r\n")}\r\n`;
}

export class RealGmailAdapter implements GmailAdapter {
  private cachedApi: GmailApi | undefined;

  constructor(
    private readonly options: {
      credentials: GmailOAuthCredentials;
      api?: GmailApi;
    },
  ) {}

  private get api(): GmailApi {
    if (this.options.api) {
      return this.options.api;
    }
    this.cachedApi ??= createGmailApi(this.options.credentials);
    return this.cachedApi;
  }

  async listHistory(startHistoryId: string) {
    const records: GmailHistoryRecord[] = [];
    const seen = new Set<string>();
    let pageToken: string | undefined;
    let latestHistoryId = startHistoryId;

    try {
      do {
        const page: GmailHistoryPage = await this.api.listHistory({
          startHistoryId,
          pageToken,
        });
        if (page.historyId) {
          latestHistoryId = page.historyId;
        }
        for (const history of page.history ?? []) {
          for (const added of history.messagesAdded ?? []) {
            const messageId = added.message?.id;
            const threadId = added.message?.threadId;
            if (!messageId || !threadId || seen.has(messageId)) {
              continue;
            }
            seen.add(messageId);
            records.push({ messageId, threadId });
          }
        }
        pageToken = page.nextPageToken ?? undefined;
      } while (pageToken);
    } catch (error) {
      if (isInvalidHistoryError(error)) {
        return {
          records: [],
          latestHistoryId: startHistoryId,
          requiresFullSync: true,
        };
      }
      throw error;
    }

    return { records, latestHistoryId, requiresFullSync: false };
  }

  async listMessagesSince(since: Date) {
    const records: GmailHistoryRecord[] = [];
    const seen = new Set<string>();
    let pageToken: string | undefined;
    const afterEpochSeconds = Math.max(0, Math.floor(since.getTime() / 1000));

    do {
      const page = await this.api.listMessages({
        query: `after:${afterEpochSeconds} in:anywhere`,
        pageToken,
      });
      for (const message of page.messages ?? []) {
        const messageId = message.id;
        const threadId = message.threadId;
        if (!messageId || !threadId || seen.has(messageId)) {
          continue;
        }
        seen.add(messageId);
        records.push({ messageId, threadId });
      }
      pageToken = page.nextPageToken ?? undefined;
    } while (pageToken);

    return records;
  }

  async getMessage(messageId: string) {
    const raw = await this.api.getMessage(messageId);
    const hydrated = await hydrateAttachments(raw, this.api);
    return parseGmailApiMessage(hydrated);
  }

  async getMessageManifest(messageId: string) {
    return parseGmailApiMessageManifest(await this.api.getMessage(messageId));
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
    attachments?: GmailOutboundAttachment[];
  }) {
    assertOutboundEmailEnabled();
    const raw = Buffer.from(buildRfc822(input)).toString("base64url");
    const sent = await this.api.sendRaw(raw, input.threadId);
    return { messageId: sent.id, threadId: sent.threadId };
  }

  async renewWatch() {
    const watch = await this.api.watch(this.options.credentials.topicName);
    return {
      historyId: watch.historyId,
      expiration: new Date(Number(watch.expiration)),
    };
  }
}
