export const TICKET_ATTACHMENT_ERRORS = {
  DOWNLOAD: "Attachment is not available for download",
} as const;

export function ticketAttachmentUrl(attachmentId: string, download = false) {
  const base = `/api/tickets/attachments/${attachmentId}`;
  return download ? `${base}?download=1` : base;
}
