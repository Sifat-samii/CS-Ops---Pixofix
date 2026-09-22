"use client";

import { Download, FileText, X, ZoomIn } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

import { isImageAttachmentMimeType, messageAttachmentUrl } from "../../lib/messages/domain";

function formatFileSize(sizeBytes: number) {
  if (sizeBytes < 1024) {
    return `${sizeBytes} B`;
  }
  if (sizeBytes < 1024 * 1024) {
    return `${(sizeBytes / 1024).toFixed(1)} KB`;
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MessageAttachmentChip({
  attachment,
  viewUrl = messageAttachmentUrl(attachment.id),
  downloadUrl = messageAttachmentUrl(attachment.id, true),
}: {
  attachment: {
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  };
  viewUrl?: string;
  downloadUrl?: string;
}) {
  const isImage = isImageAttachmentMimeType(attachment.mimeType, attachment.fileName);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!isImage) {
      return;
    }

    let cancelled = false;
    let objectUrl: string | undefined;

    async function loadPreview() {
      try {
        const response = await fetch(viewUrl, { credentials: "include" });
        if (!response.ok) {
          throw new Error("Could not load attachment preview");
        }
        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) {
          setPreviewUrl(objectUrl);
          setLoaded(true);
          setFailed(false);
        }
      } catch {
        if (!cancelled) {
          setPreviewUrl(null);
          setFailed(true);
          setLoaded(false);
        }
      }
    }

    void loadPreview();

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [isImage, viewUrl]);

  if (isImage) {
    return (
      <>
        <div className="group relative mt-2 inline-flex max-w-full flex-col">
          <div className="relative overflow-hidden rounded-xl border border-border/80 bg-elevated/40 shadow-sm">
            {!loaded && !failed ? (
              <div
                aria-busy="true"
                className="flex h-44 w-72 max-w-full animate-pulse items-center justify-center bg-hover-fill/60 sm:w-80"
                role="status"
              >
                <span className="sr-only">Loading image</span>
              </div>
            ) : null}
            {failed ? (
              <div className="flex h-44 w-72 max-w-full flex-col items-center justify-center gap-2 bg-hover-fill/40 px-4 text-center sm:w-80">
                <p className="text-sm text-muted">Could not load image preview.</p>
                <a
                  className="ui-btn px-3 py-1.5 text-xs"
                  href={downloadUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  Download {attachment.fileName}
                </a>
              </div>
            ) : previewUrl ? (
              <Image
                alt={attachment.fileName}
                className="max-h-80 max-w-full cursor-zoom-in object-contain"
                height={900}
                onClick={() => setLightboxOpen(true)}
                onError={() => setFailed(true)}
                src={previewUrl}
                unoptimized
                width={1200}
              />
            ) : null}
            {!failed && loaded && previewUrl ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/55 to-transparent px-3 py-2 opacity-0 transition-opacity group-hover:opacity-100">
                <p className="truncate text-xs font-medium text-white/95">
                  {attachment.fileName}
                </p>
                <div className="pointer-events-auto flex items-center gap-1">
                  <button
                    aria-label="View full size"
                    className="rounded-md p-1.5 text-white/90 transition-colors hover:bg-white/15"
                    onClick={() => setLightboxOpen(true)}
                    type="button"
                  >
                    <ZoomIn aria-hidden size={16} strokeWidth={1.75} />
                  </button>
                  <a
                    aria-label={`Download ${attachment.fileName}`}
                    className="rounded-md p-1.5 text-white/90 transition-colors hover:bg-white/15"
                    href={downloadUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <Download aria-hidden size={16} strokeWidth={1.75} />
                  </a>
                </div>
              </div>
            ) : null}
          </div>
        </div>
        {lightboxOpen && previewUrl ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
            onClick={() => setLightboxOpen(false)}
            role="presentation"
          >
            <button
              aria-label="Close image preview"
              className="absolute top-4 right-4 rounded-full bg-black/50 p-2 text-white transition-colors hover:bg-black/70"
              onClick={() => setLightboxOpen(false)}
              type="button"
            >
              <X aria-hidden size={20} />
            </button>
            <Image
              alt={attachment.fileName}
              className="max-h-[90vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
              height={1200}
              onClick={(event) => event.stopPropagation()}
              src={previewUrl}
              unoptimized
              width={1600}
            />
          </div>
        ) : null}
      </>
    );
  }

  return (
    <div className="mt-2 inline-flex max-w-full items-center gap-3 rounded-xl border border-border/80 bg-elevated/50 px-3 py-2.5 shadow-sm">
      <span
        aria-hidden
        className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent"
      >
        <FileText size={18} strokeWidth={1.75} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-text-primary">
          {attachment.fileName}
        </p>
        <p className="text-xs text-muted">{formatFileSize(attachment.sizeBytes)}</p>
      </div>
      <a
        className="ui-btn shrink-0 px-2.5 py-1.5 text-xs"
        href={downloadUrl}
        rel="noreferrer"
        target="_blank"
      >
        Download
      </a>
    </div>
  );
}
