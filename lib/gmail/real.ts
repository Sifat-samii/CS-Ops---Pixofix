import { google } from "googleapis";

import type { GmailOAuthCredentials } from "./credentials";
import {
  parseGmailApiMessage,
  type GmailApiMessage,
  type GmailApiPart,
} from "./parse-message";
import type { GmailAdapter, GmailHistoryRecord } from "./types";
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
    if (part.filename?.trim() && attachmentId && !part.body?.data) {
      const data = await api.getAttachment(messageId, attachmentId);
      part.body = { ...part.body, data };
    }
  }
  await visit(message.payload);
  return message;
}

function buildRfc822(input: {
  to: string[];
  subject: string;
  textBody: string;
  htmlBody?: string;
  inReplyTo?: string;
  references?: string;
}): string {
  const headers = [`To: ${input.to.join(", ")}`, `Subject: ${input.subject}`];
  if (input.inReplyTo) {
    headers.push(`In-Reply-To: ${input.inReplyTo}`);
  }
  if (input.references) {
    headers.push(`References: ${input.references}`);
  }
  headers.push("MIME-Version: 1.0");
  if (input.htmlBody) {
    const boundary = "tuuo_cs_ops_alt";
    headers.push(
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
    );
    return `${headers.join("\r\n")}\r\n\r\n--${boundary}\r\nContent-Type: text/plain; charset="UTF-8"\r\n\r\n${input.textBody}\r\n--${boundary}\r\nContent-Type: text/html; charset="UTF-8"\r\n\r\n${input.htmlBody}\r\n--${boundary}--\r\n`;
  }
  headers.push('Content-Type: text/plain; charset="UTF-8"');
  return `${headers.join("\r\n")}\r\n\r\n${input.textBody}`;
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

  async getMessage(messageId: string) {
    const raw = await this.api.getMessage(messageId);
    const hydrated = await hydrateAttachments(raw, this.api);
    return parseGmailApiMessage(hydrated);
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
