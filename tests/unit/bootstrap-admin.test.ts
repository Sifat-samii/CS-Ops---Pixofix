import { PassThrough, Writable } from "node:stream";

import { describe, expect, it } from "vitest";

import {
  assertAdminCandidate,
  assertStrongPassword,
  readHiddenInput,
} from "../../scripts/bootstrap-admin";

describe("admin bootstrap validation", () => {
  it("accepts an Admin employee ID", () => {
    expect(
      assertAdminCandidate({ employeeId: "2061", role: "ADMIN" }),
    ).toEqual({
      employeeId: "2061",
      role: "ADMIN",
    });
  });

  it("refuses non-admin employee IDs", () => {
    expect(() =>
      assertAdminCandidate({
        employeeId: "1348",
        role: "CS_EXECUTIVE",
      }),
    ).toThrow(/admin/i);
  });

  it("refuses weak passwords", () => {
    expect(() => assertStrongPassword("short")).toThrow(/password/i);
    expect(() => assertStrongPassword("Pa0rd1x")).toThrow(/password/i);
    expect(() => assertStrongPassword("alllowercasebutlong1")).toThrow(
      /password/i,
    );
  });

  it("accepts an 8-character password without a symbol", () => {
    expect(assertStrongPassword("Passw0rd")).toBe(undefined);
  });

  it("reads hidden input without echoing and removes its listener", async () => {
    const input = new PassThrough() as PassThrough & {
      isRaw: boolean;
      isTTY: boolean;
      setRawMode(mode: boolean): void;
    };
    const rawModes: boolean[] = [];
    let outputText = "";
    const output = new Writable({
      write(chunk, _encoding, callback) {
        outputText += chunk.toString();
        callback();
      },
    }) as Writable & { isTTY: boolean };

    input.isRaw = false;
    input.isTTY = true;
    input.setRawMode = (mode) => {
      input.isRaw = mode;
      rawModes.push(mode);
    };
    output.isTTY = true;

    const passwordPromise = readHiddenInput({
      input,
      output,
      prompt: "Password: ",
    });
    input.write("Never-Echo-This-Password-2026!");
    input.write("\r");

    await expect(passwordPromise).resolves.toBe(
      "Never-Echo-This-Password-2026!",
    );
    expect(outputText).toBe("Password: \n");
    expect(outputText).not.toContain("Never-Echo-This-Password-2026!");
    expect(input.listenerCount("data")).toBe(0);
    expect(rawModes).toEqual([true, false]);
  });
});
