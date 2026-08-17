"use client";

import { useState } from "react";

import { PageHeader } from "./page-header";

type LocalFile = {
  id: string;
  name: string;
  size: number;
  status: "queued" | "ready" | "removed";
};

export function FileManagerView() {
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [error, setError] = useState<string | null>(null);

  function addFiles(list: FileList | null) {
    if (!list || list.length === 0) {
      setError("Choose at least one local file to preview.");
      return;
    }
    setError(null);
    const next = [...list].map((file) => ({
      id: `${file.name}-${file.size}-${file.lastModified}`,
      name: file.name,
      size: file.size,
      status: "ready" as const,
    }));
    setFiles((current) => [...current, ...next]);
  }

  return (
    <section>
      <PageHeader
        kicker="Workspace"
        subtitle="Local-only file manager preview. Backend integration is not enabled."
        title="Upload / Download Manager"
      />
      <div className="ui-panel-dashed">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Backend integration not enabled</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-muted">
            You can browse this screen, but no upload leaves the browser. Email
            attachments continue to use the private scanned store.
          </p>
          <label className="ui-btn ui-btn-primary mt-5 cursor-pointer px-4 py-2">
            Add local files
            <input
              accept="*/*"
              className="sr-only"
              multiple
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = "";
              }}
              type="file"
            />
          </label>
        </div>
      </div>
      {error ? (
        <p className="mt-4 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {files.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          No local files selected yet.
        </p>
      ) : (
        <ul className="ui-panel mt-5 space-y-2 p-4">
          {files.map((file) => (
            <li
              className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-4 py-3 text-sm"
              key={file.id}
            >
              <span>
                {file.name} · {Math.max(1, Math.round(file.size / 1024))} KB ·{" "}
                {file.status}
              </span>
              <button
                className="ui-btn px-3 py-1.5 text-xs"
                onClick={() =>
                  setFiles((current) =>
                    current.filter((item) => item.id !== file.id),
                  )
                }
                type="button"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
