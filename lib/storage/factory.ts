import { LocalFileObjectStore } from "./local-files";
import { MinioObjectStore, minioConfigFromEnv } from "./minio";
import type { ObjectStore } from "./types";

let store: ObjectStore | undefined;

export function getObjectStore(): ObjectStore {
  if (!store) {
    const minio = minioConfigFromEnv();
    if (minio) {
      store = new MinioObjectStore(minio);
    } else if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Persistent object storage is not configured. Set the MINIO_* variables before enabling uploads.",
      );
    } else {
      store = new LocalFileObjectStore();
    }
  }
  return store;
}

export function resetObjectStoreForTests() {
  store = undefined;
}
