import { TicketAttachmentChip } from "./ticket-attachment-chip";

export function TicketAttachmentsPanel({
  attachments,
  fileLinks,
}: {
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    scanStatus: string;
  }>;
  fileLinks: Array<{
    id: string;
    url: string;
    host: string;
    provider: string;
  }>;
}) {
  const empty = attachments.length === 0 && fileLinks.length === 0;
  return (
    <div className="space-y-4 px-3 py-3 text-sm">
      {empty ? (
        <p className="text-muted">
          No email attachments or file links on this ticket.
        </p>
      ) : null}
      {attachments.length > 0 ? (
        <div>
          <h3 className="mb-2 text-xs font-semibold text-muted">Email</h3>
          <ul className="space-y-3">
            {attachments.map((attachment) => (
              <li key={attachment.id}>
                <TicketAttachmentChip attachment={attachment} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {fileLinks.length > 0 ? (
        <div>
          <h3 className="mb-2 text-xs font-semibold text-muted">Links</h3>
          <ul className="space-y-2">
            {fileLinks.map((link) => (
              <li key={link.id}>
                <a
                  className="text-accent hover:underline"
                  href={link.url}
                  rel="noreferrer"
                  target="_blank"
                >
                  {link.provider} · {link.host}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
