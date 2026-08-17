import { MemoryAntivirus } from "./memory";
import type { AntivirusScanner } from "../storage/types";

export function getAntivirusScanner(): AntivirusScanner {
  return new MemoryAntivirus(
    process.env.ANTIVIRUS_FORCE_RESULT === "INFECTED"
      ? "INFECTED"
      : process.env.ANTIVIRUS_FORCE_RESULT === "FAILED"
        ? "FAILED"
        : "CLEAN",
  );
}
