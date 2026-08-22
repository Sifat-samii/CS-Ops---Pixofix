import type { ObjectStore } from "./types";

export class MemoryObjectStore implements ObjectStore {
  readonly objects = new Map<string, Buffer>();

  async put(input: {
    bucket: "quarantine" | "private";
    key: string;
    body: Buffer;
    mimeType: string;
  }) {
    this.objects.set(`${input.bucket}:${input.key}`, input.body);
  }

  async move(input: {
    fromBucket: "quarantine" | "private";
    toBucket: "quarantine" | "private";
    key: string;
  }) {
    const current = this.objects.get(`${input.fromBucket}:${input.key}`);
    if (!current) {
      throw new Error("Object not found");
    }
    this.objects.set(`${input.toBucket}:${input.key}`, current);
    this.objects.delete(`${input.fromBucket}:${input.key}`);
  }

  async get(input: { bucket: "quarantine" | "private"; key: string }) {
    return this.objects.get(`${input.bucket}:${input.key}`) ?? null;
  }

  async signedUrl(input: {
    bucket: "private";
    key: string;
    expiresInSeconds: number;
  }) {
    if (!this.objects.has(`${input.bucket}:${input.key}`)) {
      throw new Error("Object not found");
    }
    return `https://files.local/${input.key}?exp=${input.expiresInSeconds}`;
  }
}
