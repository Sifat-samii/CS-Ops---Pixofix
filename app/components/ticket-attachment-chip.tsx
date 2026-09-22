"use client";

import { ticketAttachmentUrl } from "../../lib/tickets/domain/attachments";
import { MessageAttachmentChip } from "./messages-attachment-chip";

function formatFileSize(sizeBytes: number) {
  if (sizeBytes < 1024) {
    return `${sizeBytes} B`;
  }
  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1)} KB`;
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TicketAttachmentChip({
  attachment,
}: {
  attachment: {
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    scanStatus: string;
  };
}) {
  if (attachment.scanStatus !== "CLEAN") {
    return (
      <div className="mt-2 inline-flex max-w-full flex-col gap-0.5 rounded-xl border border-border/80 bg-elevated/50 px-3 py-2.5 shadow-sm">
        <p className="truncate text-sm font-medium text-text-primary">
          {attachment.fileName}
        </p>
        <p className="text-xs text-muted">{formatFileSize(attachment.sizeBytes)}</p>
        <p className="text-xs text-danger">
          Download blocked until the file is clean.
        </p>
      </div>
    );
  }

  return (
    <MessageAttachmentChip
      attachment={attachment}
      downloadUrl={ticketAttachmentUrl(attachment.id, true)}
      viewUrl={ticketAttachmentUrl(attachment.id)}
    />
  );
}
