import { LocalFileObjectStore } from "./local-files";
import { MemoryObjectStore } from "./memory";
import type { ObjectStore } from "./types";

let store: ObjectStore | undefined;

export function getObjectStore(): ObjectStore {
  if (!store) {
    store =
      process.env.NODE_ENV === "production"
        ? new MemoryObjectStore()
        : new LocalFileObjectStore();
  }
  return store;
}
