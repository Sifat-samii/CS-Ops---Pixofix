import type { AntivirusScanner } from "../storage/types";

export class MemoryAntivirus implements AntivirusScanner {
  constructor(private readonly result: "CLEAN" | "INFECTED" | "FAILED" = "CLEAN") {}

  async scan() {
    return this.result;
  }
}
