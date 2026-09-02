import net from "node:net";

import type { AntivirusScanner } from "../storage/types";

const EICAR =
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

export class ClamAvScanner implements AntivirusScanner {
  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly options: { timeoutMs?: number } = {},
  ) {}

  async scan(body: Buffer): Promise<"CLEAN" | "INFECTED" | "FAILED"> {
    try {
      const response = await this.instreamScan(body);
      const normalized = response.trim().toUpperCase();
      if (normalized.endsWith("OK")) {
        return "CLEAN";
      }
      if (normalized.includes("FOUND")) {
        return "INFECTED";
      }
      return "FAILED";
    } catch {
      return "FAILED";
    }
  }

  private instreamScan(body: Buffer): Promise<string> {
    const timeoutMs = this.options.timeoutMs ?? 8_000;
    return new Promise((resolve, reject) => {
      const socket = net.createConnection(
        { host: this.host, port: this.port },
        () => {
          socket.write("zINSTREAM\0");
          this.writeChunk(socket, body);
          this.writeChunk(socket, Buffer.alloc(0));
        },
      );

      let settled = false;
      const finish = (fn: () => void) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        fn();
      };

      const timer = setTimeout(() => {
        finish(() => reject(new Error("ClamAV scan timed out")));
      }, timeoutMs);

      let response = "";
      socket.setEncoding("utf8");
      socket.setTimeout(timeoutMs);
      socket.on("timeout", () => {
        finish(() => reject(new Error("ClamAV scan timed out")));
      });
      socket.on("data", (chunk) => {
        response += chunk;
      });
      socket.on("error", (error) => {
        finish(() => reject(error));
      });
      socket.on("end", () => finish(() => resolve(response)));
      socket.on("close", () => finish(() => resolve(response)));
    });
  }

  private writeChunk(socket: net.Socket, chunk: Buffer) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(chunk.byteLength, 0);
    socket.write(length);
    if (chunk.byteLength > 0) {
      socket.write(chunk);
    }
  }
}

export function clamAvConfigFromEnv(): { host: string; port: number } | null {
  const host = process.env.CLAMAV_HOST?.trim();
  if (!host) {
    return null;
  }
  const port = Number(process.env.CLAMAV_PORT ?? 3310);
  if (!Number.isFinite(port) || port <= 0) {
    return null;
  }
  return { host, port };
}

export { EICAR };
