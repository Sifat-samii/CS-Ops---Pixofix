"use client";

import { FileText, X } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { ticketAttachmentUrl } from "../../lib/tickets/domain/attachments";
import type { EmailResourceSource, TicketResourceFile } from "../../lib/tickets/domain/email-resource-types";
import { ModalSurface } from "./modal";

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TicketResourceFileRow({ file, unverified = false }: { file: TicketResourceFile; unverified?: boolean }) {
  const [preview, setPreview] = useState(false);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const clean = file.scanStatus === "CLEAN";
  const image = file.mimeType === "image/png" || file.mimeType === "image/jpeg";
  const viewUrl = ticketAttachmentUrl(file.id);
  return (
    <div className="min-w-0 py-3">
      <div className="flex min-w-0 items-start gap-2">
        {!unverified ? <span aria-hidden className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-hover-fill text-muted">
          {clean && image && !thumbnailFailed ? <Image alt="" className="h-10 w-10 object-contain" height={40} loading="lazy" onError={() => setThumbnailFailed(true)} src={viewUrl} unoptimized width={40} /> : <FileText size={18} />}
        </span> : null}
        <div className="min-w-0 flex-1">
          <p className="break-words text-xs font-semibold [overflow-wrap:anywhere]">{file.fileName}</p>
          <p className="mt-0.5 text-xs text-muted">{fileSize(file.sizeBytes)}</p>
          {!clean ? <p className="mt-1 text-xs text-danger">Download blocked until the file is clean.</p> : null}
        </div>
      </div>
      {clean ? <div className="mt-2 flex flex-wrap gap-2">
        {image && !unverified ? <button aria-label={`Preview ${file.fileName}`} className="ui-btn px-2 py-1 text-xs" onClick={() => { setPreviewFailed(false); setPreview(true); }} type="button">Preview</button> : null}
        <a aria-label={`Download ${file.fileName}`} className="ui-btn px-2 py-1 text-xs" href={ticketAttachmentUrl(file.id, true)} rel="noopener noreferrer" target="_blank">Download</a>
      </div> : null}
      {!unverified ? <ResourceSources sources={file.sources} /> : null}
      {preview ? <ModalSurface className="ui-panel w-[calc(100%-2rem)] max-w-4xl p-4" label={`Preview ${file.fileName}`} onClose={() => setPreview(false)}>
        <div className="mb-3 flex items-start justify-between gap-3"><p className="min-w-0 break-words text-sm font-semibold [overflow-wrap:anywhere]">{file.fileName}</p><button aria-label="Close image preview" className="ui-icon-btn shrink-0" onClick={() => setPreview(false)} type="button"><X aria-hidden size={18} /></button></div>
        {previewFailed ? <p className="py-8 text-center text-sm text-muted" role="status">Could not load this preview. You can still download the file.</p> : <Image alt={file.fileName} className="max-h-[70dvh] w-full object-contain" height={900} onError={() => setPreviewFailed(true)} src={viewUrl} unoptimized width={1200} />}
        <a className="ui-btn mt-3 inline-flex px-3 py-1.5 text-xs" href={ticketAttachmentUrl(file.id, true)} rel="noopener noreferrer" target="_blank">Download {file.fileName}</a>
      </ModalSurface> : null}
    </div>
  );
}

const sourceDate = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka", hour12: true });

function Source({ source }: { source: EmailResourceSource }) {
  return <div className="min-w-0 space-y-1 text-[11px] text-muted">
    <p className="break-all">{source.fromAddress}</p>
    <p><time dateTime={source.sentAt}>{sourceDate.format(new Date(source.sentAt))}</time> · Dhaka{source.delivery === "HELD" ? <span className="ml-1 font-semibold text-warning">· Not sent</span> : null}</p>
    <button aria-label={`View email from ${source.fromAddress}, ${sourceDate.format(new Date(source.sentAt))}`} className="inline-flex min-h-7 items-center font-medium text-accent underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-accent" onClick={() => {
      const heading = document.getElementById(`ticket-message-${source.messageId}`);
      if (!heading) return;
      // On phones the conversation and context are separate panes.
      if (!heading.getClientRects().length) {
        document.querySelector<HTMLButtonElement>('button[aria-controls="ticket-pane-conversation"]')?.click();
      }
      requestAnimationFrame(() => {
        heading.setAttribute("tabindex", "-1");
        heading.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
        heading.focus({ preventScroll: true });
      });
    }} type="button">View email</button>
  </div>;
}

export function ResourceSources({ sources }: { sources: EmailResourceSource[] }) {
  if (!sources.length) return null;
  return <div className="mt-2 min-w-0">
    <Source source={sources[0]} />
    {sources.length > 1 ? <details className="mt-2"><summary className="cursor-pointer text-[11px] text-muted">{sources.length - 1} more {sources.length === 2 ? "email" : "emails"}</summary><div className="mt-2 space-y-3">{sources.slice(1).map(source => <Source key={source.messageId} source={source} />)}</div></details> : null}
  </div>;
}
