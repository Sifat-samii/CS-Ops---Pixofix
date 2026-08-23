import net from "node:net";

import type { AntivirusScanner } from "../storage/types";

const EICAR =
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

export class ClamAvScanner implements AntivirusScanner {
  constructor(
    private readonly host: string,
    private readonly port: number,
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
    return new Promise((resolve, reject) => {
      const socket = net.createConnection(
        { host: this.host, port: this.port },
        () => {
          socket.write("zINSTREAM\0");
          this.writeChunk(socket, body);
          this.writeChunk(socket, Buffer.alloc(0));
        },
      );

      let response = "";
      socket.setEncoding("utf8");
      socket.on("data", (chunk) => {
        response += chunk;
      });
      socket.on("error", reject);
      socket.on("end", () => resolve(response));
      socket.on("close", () => resolve(response));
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
