import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

import type { ObjectStore } from "./types";

const ROOT = path.join(process.cwd(), ".data", "object-store");

function objectPath(bucket: string, key: string) {
  return path.join(ROOT, bucket, key);
}

export class LocalFileObjectStore implements ObjectStore {
  async put(input: {
    bucket: "quarantine" | "private";
    key: string;
    body: Buffer;
    mimeType: string;
  }) {
    const filePath = objectPath(input.bucket, input.key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, input.body);
  }

  async move(input: {
    fromBucket: "quarantine" | "private";
    toBucket: "quarantine" | "private";
    key: string;
  }) {
    const fromPath = objectPath(input.fromBucket, input.key);
    const toPath = objectPath(input.toBucket, input.key);
    await mkdir(path.dirname(toPath), { recursive: true });
    await rename(fromPath, toPath);
  }

  async get(input: { bucket: "quarantine" | "private"; key: string }) {
    try {
      return await readFile(objectPath(input.bucket, input.key));
    } catch {
      return null;
    }
  }

  async signedUrl(input: {
    bucket: "private";
    key: string;
    expiresInSeconds: number;
  }) {
    const body = await this.get({ bucket: input.bucket, key: input.key });
    if (!body) {
      throw new Error("Object not found");
    }
    return `https://files.local/${input.key}?exp=${input.expiresInSeconds}`;
  }
}
