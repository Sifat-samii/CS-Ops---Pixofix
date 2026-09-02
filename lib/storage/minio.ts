import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import type { ObjectStore } from "./types";

type BucketName = "quarantine" | "private";

function objectPath(bucket: BucketName, key: string) {
  return `${bucket}/${key}`;
}

export class MinioObjectStore implements ObjectStore {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(input: {
    endpoint: string;
    accessKey: string;
    secretKey: string;
    bucket: string;
  }) {
    this.bucket = input.bucket;
    this.client = new S3Client({
      region: "us-east-1",
      endpoint: input.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: input.accessKey,
        secretAccessKey: input.secretKey,
      },
    });
  }

  async put(input: {
    bucket: BucketName;
    key: string;
    body: Buffer;
    mimeType: string;
  }) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: objectPath(input.bucket, input.key),
        Body: input.body,
        ContentType: input.mimeType,
      }),
      { abortSignal: AbortSignal.timeout(8_000) },
    );
  }

  async move(input: {
    fromBucket: BucketName;
    toBucket: BucketName;
    key: string;
  }) {
    const sourceKey = objectPath(input.fromBucket, input.key);
    const destinationKey = objectPath(input.toBucket, input.key);
    await this.client.send(
      new CopyObjectCommand({
        Bucket: this.bucket,
        CopySource: `${this.bucket}/${sourceKey}`,
        Key: destinationKey,
      }),
      { abortSignal: AbortSignal.timeout(8_000) },
    );
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: sourceKey,
      }),
      { abortSignal: AbortSignal.timeout(8_000) },
    );
  }

  async get(input: { bucket: BucketName; key: string }) {
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: objectPath(input.bucket, input.key),
        }),
        { abortSignal: AbortSignal.timeout(8_000) },
      );
      if (!response.Body) {
        return null;
      }
      return Buffer.from(await response.Body.transformToByteArray());
    } catch {
      return null;
    }
  }

  async signedUrl(input: {
    bucket: "private";
    key: string;
    expiresInSeconds: number;
  }) {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: objectPath(input.bucket, input.key),
    });
    return getSignedUrl(this.client, command, {
      expiresIn: input.expiresInSeconds,
    });
  }
}

export function minioConfigFromEnv():
  | {
      endpoint: string;
      accessKey: string;
      secretKey: string;
      bucket: string;
    }
  | null {
  const endpoint = process.env.MINIO_ENDPOINT?.trim();
  const accessKey = process.env.MINIO_ACCESS_KEY?.trim();
  const secretKey = process.env.MINIO_SECRET_KEY?.trim();
  const bucket = process.env.MINIO_BUCKET?.trim();
  if (!endpoint || !accessKey || !secretKey || !bucket) {
    return null;
  }
  return { endpoint, accessKey, secretKey, bucket };
}
