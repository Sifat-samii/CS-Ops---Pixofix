"use client";

import { FileText, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import {
  createChannelTemplateAction,
  deleteChannelTemplateAction,
} from "../(protected)/messages/actions";
import { FormError } from "./form-error";
import { MessagesRichField } from "./messages-rich-textarea";
import { clearMessageDraft } from "./messages-text-editor-state";
import { MessagesModal } from "./messages-rail";

export type ChannelTemplate = {
  id: string;
  title: string;
  body: string;
};

export function MessagesChannelTemplates({
  canManage,
  conversationId,
  onOpenChange,
  onTemplatesChange,
  open: controlledOpen,
  showTrigger = true,
  templates,
}: {
  canManage: boolean;
  conversationId: string;
  onOpenChange?: (open: boolean) => void;
  onTemplatesChange: (templates: ChannelTemplate[]) => void;
  open?: boolean;
  showTrigger?: boolean;
  templates: ChannelTemplate[];
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = onOpenChange ?? setInternalOpen;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  function closeModal() {
    setOpen(false);
    setAddOpen(false);
    setTitle("");
    setBody("");
    clearMessageDraft(`template-new:${conversationId}`);
    setError(undefined);
  }

  async function createTemplate() {
    setPending(true);
    setError(undefined);
    const formData = new FormData();
    formData.set("conversationId", conversationId);
    formData.set("title", title);
    formData.set("body", body);
    const result = await createChannelTemplateAction({}, formData);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.templates) {
      onTemplatesChange(result.templates);
    }
    setTitle("");
    setBody("");
    clearMessageDraft(`template-new:${conversationId}`);
    setAddOpen(false);
  }

  async function removeTemplate(templateId: string) {
    if (!window.confirm("Remove this template from the channel?")) {
      return;
    }
    setPending(true);
    setError(undefined);
    const formData = new FormData();
    formData.set("conversationId", conversationId);
    formData.set("templateId", templateId);
    const result = await deleteChannelTemplateAction({}, formData);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.templates) {
      onTemplatesChange(result.templates);
    }
  }

  return (
    <>
      {showTrigger ? (
        <button
          className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-elevated/50 px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-border hover:bg-hover-fill hover:text-text-primary"
          onClick={() => setOpen(true)}
          type="button"
        >
          <FileText aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          {templates.length} {templates.length === 1 ? "template" : "templates"}
        </button>
      ) : null}
      {open ? (
        <MessagesModal
          onClose={closeModal}
          subtitle={
            canManage
              ? "Add quick-reply templates for this channel"
              : "Type /name while composing to insert a template"
          }
          title="Channel templates"
        >
          {templates.length === 0 ? (
            <p className="text-sm text-muted">
              {canManage
                ? "No templates yet. Add one to give members draft text while they type."
                : "This channel has no templates yet."}
            </p>
          ) : (
            <ul className="max-h-64 space-y-2 overflow-y-auto" role="list">
              {templates.map((template) => (
                <li
                  className="rounded-md border border-border/70 bg-elevated/40 px-3 py-2"
                  key={template.id}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-medium text-accent">
                        /{template.title}
                      </p>
                      <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm text-muted">
                        {template.body}
                      </p>
                    </div>
                    {canManage ? (
                      <button
                        aria-label={`Remove template ${template.title}`}
                        className="shrink-0 rounded p-1.5 text-muted transition-colors hover:bg-danger/15 hover:text-danger disabled:opacity-45"
                        disabled={pending}
                        onClick={() => {
                          void removeTemplate(template.id);
                        }}
                        type="button"
                      >
                        <Trash2 aria-hidden size={16} strokeWidth={1.75} />
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {canManage ? (
            <div className="mt-4 border-t border-border pt-4">
              {addOpen ? (
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">Template name</span>
                    <input
                      className="ui-field w-full px-3 py-2 text-sm"
                      disabled={pending}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="shift-handoff"
                      value={title}
                    />
                    <span className="text-[11px] text-muted">
                      Members type /name to insert this template.
                    </span>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-muted">Template text</span>
                    <MessagesRichField
                      disabled={pending}
                      draftKey={`template-new:${conversationId}`}
                      id={`template-body-${conversationId}`}
                      maxLength={8000}
                      onValueChange={setBody}
                      placeholder="Handing off to the evening shift…"
                    />
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      className="ui-btn px-3 py-2"
                      onClick={() => {
                        setAddOpen(false);
                        setTitle("");
                        setBody("");
                        clearMessageDraft(`template-new:${conversationId}`);
                      }}
                      type="button"
                    >
                      Cancel
                    </button>
                    <button
                      className="ui-btn ui-btn-primary px-3 py-2 disabled:opacity-45"
                      disabled={pending || title.trim().length === 0 || body.trim().length === 0}
                      onClick={() => {
                        void createTemplate();
                      }}
                      type="button"
                    >
                      Save template
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium text-accent transition-colors hover:bg-hover-fill"
                  disabled={pending}
                  onClick={() => setAddOpen(true)}
                  type="button"
                >
                  <Plus aria-hidden size={16} strokeWidth={1.75} />
                  Add template
                </button>
              )}
            </div>
          ) : null}
          <div className="mt-3 flex justify-end">
            <button className="ui-btn px-3 py-2" onClick={closeModal} type="button">
              Close
            </button>
          </div>
          <FormError message={error} />
        </MessagesModal>
      ) : null}
    </>
  );
}
