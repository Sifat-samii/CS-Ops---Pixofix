import net from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { ClamAvScanner } from "../../lib/antivirus/clamav";

describe("ClamAvScanner timeouts", () => {
  let server: net.Server | undefined;
  const sockets = new Set<net.Socket>();

  afterEach(async () => {
    for (const socket of sockets) {
      socket.destroy();
    }
    sockets.clear();
    if (!server) {
      return;
    }
    const closing = server;
    server = undefined;
    await new Promise<void>((resolve) => closing.close(() => resolve()));
  });

  it("returns FAILED when ClamAV accepts a connection but never replies", async () => {
    server = net.createServer((socket) => {
      sockets.add(socket);
    });
    await new Promise<void>((resolve) => {
      server?.listen(0, "127.0.0.1", () => resolve());
    });
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("ClamAV test server did not bind a port");
    }

    const scanner = new ClamAvScanner("127.0.0.1", address.port, {
      timeoutMs: 200,
    });
    const startedAt = Date.now();
    await expect(scanner.scan(Buffer.from("payload"))).resolves.toBe("FAILED");
    expect(Date.now() - startedAt).toBeLessThan(1500);
  });
});
