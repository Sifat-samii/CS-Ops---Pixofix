import { MemoryObjectStore } from "./memory";
import type { ObjectStore } from "./types";

const store = new MemoryObjectStore();

export function getObjectStore(): ObjectStore {
  return store;
}
