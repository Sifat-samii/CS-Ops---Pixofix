import { describe, expect, it } from "vitest";

import { buildTicketEmailResources } from "../../lib/tickets/server/ticket-resources";

const file = { id: "f1", fileName: "proof.pdf", mimeType: "application/pdf", sizeBytes: 20, scanStatus: "CLEAN" };
const incoming = { id: "in", direction: "INBOUND" as const, delivery: "SENT" as const, fromAddress: "client@test.example", sentAt: new Date("2026-11-03T10:00:00Z"), textBody: "See https://work.test/brief?token=keep", attachments: [file] };

describe("ticket email resource grouping", () => {
  it("keeps legacy images with unverified MIME provenance in the collapsed older-files list", () => {
    const image = { ...file, id: "old-image", fileName: "image919983.png", mimeType: "image/png", emailResourceKind: "UNKNOWN" as const };
    const resources = buildTicketEmailResources({ messages: [{ ...incoming, attachments: [image] }], attachments: [{ ...image, messageId: incoming.id }] });
    expect(resources.client.files).toEqual([]);
    expect(resources.unverified.map((entry) => entry.id)).toEqual(["old-image"]);
    expect(resources.unverified[0]?.sources).toEqual([]);
  });

  it("keeps a verified image part even when its image role remains unknown", () => {
    const image = { ...file, id: "verified-image", mimeType: "image/png", gmailPartId: "1.2", emailResourceKind: "UNKNOWN" as const };
    const resources = buildTicketEmailResources({ messages: [{ ...incoming, attachments: [image] }], attachments: [] });
    expect(resources.client.files.map((entry) => entry.id)).toEqual(["verified-image"]);
    expect(resources.unverified).toEqual([]);
  });
  it("separates client, held outgoing, and unverified files without exposing internal notes", () => {
    const resources = buildTicketEmailResources({
      messages: [incoming, { ...incoming, id: "out", direction: "OUTBOUND", delivery: "HELD", attachments: [{ ...file, id: "out-file" }] }, { ...incoming, id: "note", direction: "INTERNAL", attachments: [{ ...file, id: "note-file" }] }],
      attachments: [{ ...file, id: "legacy", messageId: null }, { ...file, messageId: "in" }, { ...file, id: "note-file", messageId: "note" }],
    });
    expect(resources.client.files.map((f) => f.id)).toEqual(["f1"]);
    expect(resources.ours.files[0]?.sources[0]?.delivery).toBe("HELD");
    expect(resources.unverified.map((f) => f.id)).toEqual(["legacy"]);
    expect(resources.client.links[0]?.url).toContain("token=keep");
    expect(resources.ours.links).toHaveLength(1);
  });

  it("deduplicates links per side retaining newest-first sources, but keeps same-name files distinct", () => {
    const resources = buildTicketEmailResources({ messages: [incoming, { ...incoming, id: "new", sentAt: new Date("2026-11-03T11:00:00Z"), attachments: [{ ...file, id: "f2" }] }], attachments: [] });
    expect(resources.client.links).toHaveLength(1);
    expect(resources.client.links[0]?.sources.map((s) => s.messageId)).toEqual(["new", "in"]);
    expect(resources.client.files.map((f) => f.id)).toEqual(["f2", "f1"]);
  });

  it("filters logo chips using stored HTML and never includes raw HTML in the resource model", () => {
    const resources = buildTicketEmailResources({ messages: [{ ...incoming, htmlBody: '<p><img src="cid:proof" alt="proof.png"></p><div class="gmail_signature"><img src="cid:image001.png@studio"></div>', attachments: [{ ...file, id: "img", mimeType: "image/png", fileName: "proof.png", contentId: "proof" }, { ...file, id: "logo", mimeType: "image/png", fileName: "image001.png" }] }], attachments: [] });
    expect(resources.client.files.map((f) => f.id)).toEqual(["img"]);
    expect(JSON.stringify(resources)).not.toContain("htmlBody");
  });
});
