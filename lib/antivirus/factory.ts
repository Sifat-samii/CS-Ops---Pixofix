import { ClamAvScanner, clamAvConfigFromEnv } from "./clamav";
import { MemoryAntivirus } from "./memory";
import type { AntivirusScanner } from "../storage/types";

let scanner: AntivirusScanner | undefined;

export function getAntivirusScanner(): AntivirusScanner {
  if (!scanner) {
    const config = clamAvConfigFromEnv();
    if (config) {
      scanner = new ClamAvScanner(config.host, config.port);
    } else {
      scanner = new MemoryAntivirus(
        process.env.ANTIVIRUS_FORCE_RESULT === "INFECTED"
          ? "INFECTED"
          : process.env.ANTIVIRUS_FORCE_RESULT === "FAILED"
            ? "FAILED"
            : process.env.NODE_ENV === "production"
              ? "FAILED"
              : "CLEAN",
      );
    }
  }
  return scanner;
}

export function resetAntivirusScannerForTests() {
  scanner = undefined;
}
