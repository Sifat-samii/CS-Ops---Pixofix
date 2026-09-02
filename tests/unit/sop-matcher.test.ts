import { describe, expect, it } from "vitest";

import { matchProcedures } from "../../lib/sop/server/sop-matcher";

const procedures = [
  procedure("client-communication", "Client communication", {
    clientTag: "Celtic",
    categoryTag: "COMMUNICATION",
  }),
  procedure("sop-1", "SOP-CS-01", { code: "SOP-CS-01", categoryTag: "NEW_ORDER" }),
  procedure("sop-2", "SOP-CS-02", { code: "SOP-CS-02", categoryTag: "REVISION" }),
  procedure("sop-3", "SOP-CS-03", { code: "SOP-CS-03", categoryTag: "NEW_ORDER" }),
  procedure("sop-4", "SOP-CS-04", { code: "SOP-CS-04" }),
  procedure("general", "General quality check"),
];

const reader = {
  sopProcedure: {
    findMany: async () => procedures,
  },
};

describe("ticket SOP matcher", () => {
  it("orders client/category guidance before ticket-state and general guidance", async () => {
    const matched = await matchProcedures(reader, {
      category: "COMMUNICATION",
      clientInternalName: "Celtic",
      needsFirstResponse: true,
      hasFiles: true,
      hasClientDue: false,
    });

    expect(matched.map(({ id }) => id)).toEqual([
      "client-communication",
      "sop-1",
      "sop-3",
      "general",
    ]);
  });

  it("matches delivery for revision or client due and never returns handover", async () => {
    const revision = await matchProcedures(reader, {
      category: "REVISION",
      needsFirstResponse: false,
      hasFiles: false,
      hasClientDue: false,
    });
    const due = await matchProcedures(reader, {
      category: "NEW_ORDER",
      needsFirstResponse: false,
      hasFiles: false,
      hasClientDue: true,
    });

    expect(revision.map(({ code }) => code)).toEqual(["SOP-CS-02", "GENERAL"]);
    expect(due.map(({ code }) => code)).toEqual(["SOP-CS-02", "GENERAL"]);
  });

  it("does not match SOP-CS-02 for a due date on a non-delivery category", async () => {
    const matched = await matchProcedures(reader, {
      category: "COMMUNICATION",
      needsFirstResponse: false,
      hasFiles: false,
      hasClientDue: true,
    });
    expect(matched.map(({ code }) => code)).toEqual(["GENERAL"]);
  });
});

function procedure(
  id: string,
  title: string,
  overrides: Partial<{
    code: string;
    clientTag: string | null;
    categoryTag: string | null;
  }> = {},
) {
  return {
    id,
    code: overrides.code ?? "GENERAL",
    title,
    description: "",
    roleTag: "CS Executive",
    clientTag: overrides.clientTag ?? null,
    categoryTag: overrides.categoryTag ?? null,
    ruleText: "",
    published: true,
    sortOrder: 1,
  };
}
