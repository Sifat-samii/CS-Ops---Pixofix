export interface ObjectStore {
  put(input: {
    bucket: "quarantine" | "private";
    key: string;
    body: Buffer;
    mimeType: string;
  }): Promise<void>;
  move(input: {
    fromBucket: "quarantine" | "private";
    toBucket: "quarantine" | "private";
    key: string;
  }): Promise<void>;
  get(input: {
    bucket: "quarantine" | "private";
    key: string;
  }): Promise<Buffer | null>;
  signedUrl(input: {
    bucket: "private";
    key: string;
    expiresInSeconds: number;
  }): Promise<string>;
}

export interface AntivirusScanner {
  scan(body: Buffer): Promise<"CLEAN" | "INFECTED" | "FAILED">;
}

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/plain",
  "application/zip",
] as const;

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_MESSAGE = 4;
export const MAX_MESSAGE_ATTACHMENT_BYTES =
  MAX_ATTACHMENT_BYTES * MAX_ATTACHMENTS_PER_MESSAGE;
