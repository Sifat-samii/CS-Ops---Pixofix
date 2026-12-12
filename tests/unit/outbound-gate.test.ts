import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import {
  assertOutboundEmailEnabled,
  isOutboundEmailEnabled,
} from "../../lib/gmail/outbound-gate";

const ROOT = process.cwd();

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return sourceFiles(path);
    }
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("outbound email gate", () => {
  it("is off unless the variable is exactly true", () => {
    expect(isOutboundEmailEnabled({})).toBe(false);
    expect(isOutboundEmailEnabled({ OUTBOUND_EMAIL_ENABLED: "" })).toBe(false);
    expect(isOutboundEmailEnabled({ OUTBOUND_EMAIL_ENABLED: "1" })).toBe(false);
    expect(isOutboundEmailEnabled({ OUTBOUND_EMAIL_ENABLED: "TRUE" })).toBe(false);
    expect(isOutboundEmailEnabled({ OUTBOUND_EMAIL_ENABLED: "yes" })).toBe(false);
    expect(isOutboundEmailEnabled({ OUTBOUND_EMAIL_ENABLED: "true" })).toBe(true);
    expect(() => assertOutboundEmailEnabled({})).toThrow(/Outbound email is off/);
  });

  it("allows Gmail sendReply only from the human Send reply workflow", () => {
    const callers = [
      ...sourceFiles(join(ROOT, "app")),
      ...sourceFiles(join(ROOT, "lib")),
      join(ROOT, "worker.ts"),
    ]
      .filter((path) => /\.sendReply\(/.test(readFileSync(path, "utf8")))
      .map((path) => relative(ROOT, path).replace(/\\/g, "/"));

    expect(callers).toEqual(["lib/tickets/server/send-ticket-reply.ts"]);
  });
});
