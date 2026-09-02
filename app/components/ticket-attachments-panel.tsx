import { AttachmentDownloadForm } from "./attachment-download";

export function TicketAttachmentsPanel({
  attachments,
  fileLinks,
}: {
  attachments: Array<{
    id: string;
    fileName: string;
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
                <p>
                  {attachment.fileName} · {attachment.scanStatus}
                </p>
                {attachment.scanStatus === "CLEAN" ? (
                  <AttachmentDownloadForm attachmentId={attachment.id} />
                ) : (
                  <p className="mt-1 text-xs text-danger">
                    Download denied until the file is clean.
                  </p>
                )}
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
