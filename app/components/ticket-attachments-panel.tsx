"use client";

import { useId, useState, useSyncExternalStore } from "react";

import type { TicketEmailResources, TicketResourceLink } from "../../lib/tickets/domain/email-resource-types";
import { ResourceSources, TicketResourceFileRow } from "./ticket-resource-file";

type Side = "client" | "ours";
const tabs = [{ id: "client", label: "Client" }, { id: "ours", label: "Our side" }] as const;
const storageEvent = "ticket-resource-side";
function subscribe(callback: () => void) {
  window.addEventListener(storageEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(storageEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

export function TicketAttachmentsPanel({ ticketId, resources }: { ticketId: string; resources: TicketEmailResources }) {
  return <ResourcePanel key={ticketId} ticketId={ticketId} resources={resources} />;
}

function ResourcePanel({ ticketId, resources }: { ticketId: string; resources: TicketEmailResources }) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [fallbackSide, setFallbackSide] = useState<Side>("client");
  const storageKey = `ticket-resources:${ticketId}:side`;
  const side = useSyncExternalStore(subscribe, () => {
    try {
      const stored = sessionStorage.getItem(storageKey);
      return stored === "ours" || stored === "client" ? stored : fallbackSide;
    } catch { return fallbackSide; }
  }, () => "client" as Side);
  function selectSide(next: Side) {
    setFallbackSide(next);
    try { sessionStorage.setItem(storageKey, next); } catch { /* Storage may be unavailable. */ }
    window.dispatchEvent(new Event(storageEvent));
  }
  const group = resources[side];
  const query = search.trim().toLocaleLowerCase();
  const files = group.files.filter(file => file.fileName.toLocaleLowerCase().includes(query));
  const links = group.links.filter(link => `${link.title} ${link.url} ${link.host}`.toLocaleLowerCase().includes(query));
  const empty = group.files.length + group.links.length === 0;
  return (
    <div className="min-w-0 space-y-4 px-3 py-3 text-sm">
      <div aria-label="Email resources" className="grid grid-cols-2 gap-1 border-b border-border" role="tablist">
        {tabs.map((tab, index) => (
          <button
            aria-controls={`${id}-panel-${tab.id}`} aria-selected={side === tab.id}
            className={`min-w-0 border-b-2 px-2 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-accent ${side === tab.id ? "border-accent text-accent" : "border-transparent text-muted hover:bg-hover-fill hover:text-text-primary"}`}
            id={`${id}-tab-${tab.id}`} key={tab.id} role="tab" tabIndex={side === tab.id ? 0 : -1} type="button"
            onClick={() => selectSide(tab.id)}
            onKeyDown={event => {
              let next: number;
              if (event.key === "ArrowRight" || event.key === "ArrowLeft") next = (index + 1) % tabs.length;
              else if (event.key === "Home") next = 0;
              else if (event.key === "End") next = tabs.length - 1;
              else return;
              event.preventDefault();
              selectSide(tabs[next].id);
              document.getElementById(`${id}-tab-${tabs[next].id}`)?.focus();
            }}
          >
            {tab.label} <span className="ml-1 tabular-nums">{resources[tab.id].files.length + resources[tab.id].links.length}</span>
          </button>
        ))}
      </div>
      <label className="block text-xs font-medium" htmlFor={`${id}-search`}>
        Search files and links
        <input className="ui-field mt-1 min-h-9 w-full min-w-0 px-2.5 py-2 text-xs" id={`${id}-search`} onChange={event => setSearch(event.target.value)} placeholder="Filename, title or URL" type="search" value={search} />
      </label>
      {tabs.map(tab => (
        <section aria-labelledby={`${id}-tab-${tab.id}`} hidden={side !== tab.id} id={`${id}-panel-${tab.id}`} key={tab.id} role="tabpanel" tabIndex={0}>
          {side === tab.id ? (
            <div className="space-y-4">
              <p aria-live="polite" className="text-xs text-muted">
                {empty ? (side === "client" ? "No client files or links yet." : "No files or links from our side yet.") : files.length + links.length === 0 ? "No files or links match your search." : `${files.length} ${files.length === 1 ? "file" : "files"} · ${links.length} ${links.length === 1 ? "link" : "links"}${query ? " matching" : ""}`}
              </p>
              {files.length > 0 ? <section aria-labelledby={`${id}-files`}><h3 className="mb-1 text-xs font-semibold" id={`${id}-files`}>Files</h3><ul className="divide-y divide-border">{files.map(file => <li key={file.id}><TicketResourceFileRow file={file} /></li>)}</ul></section> : null}
              {links.length > 0 ? <section aria-labelledby={`${id}-links`}><h3 className="mb-1 text-xs font-semibold" id={`${id}-links`}>Links</h3><ul className="divide-y divide-border">{links.map(link => <li key={link.id}><ResourceLink link={link} /></li>)}</ul></section> : null}
            </div>
          ) : null}
        </section>
      ))}
      {resources.unverified.length > 0 ? (
        <details className="border-t border-border pt-3">
          <summary className="cursor-pointer text-xs font-medium leading-5">Older files — source unverified <span className="tabular-nums">({resources.unverified.length})</span></summary>
          <p className="mt-2 text-xs text-muted">These older files could not be verified against their source emails.</p>
          <ul className="mt-1 divide-y divide-border">{resources.unverified.map(file => <li key={file.id}><TicketResourceFileRow file={file} unverified /></li>)}</ul>
        </details>
      ) : null}
    </div>
  );
}

function ResourceLink({ link }: { link: TicketResourceLink }) {
  const [feedback, setFeedback] = useState("");
  return (
    <div className="min-w-0 py-3">
      <p className="break-words text-xs font-semibold [overflow-wrap:anywhere]">{link.title || link.host}</p>
      <p className="mt-0.5 break-all text-xs text-muted">{link.host}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <a aria-label={`Open ${link.title || link.host}`} className="ui-btn px-2 py-1 text-xs" href={link.url} rel="noopener noreferrer" target="_blank">Open</a>
        <button aria-label={`Copy link to ${link.title || link.host}`} className="ui-btn px-2 py-1 text-xs" onClick={async () => {
          try { await navigator.clipboard.writeText(link.url); setFeedback("Link copied."); }
          catch { setFeedback("Could not copy. Open the link and copy its address."); }
        }} type="button">Copy link</button>
      </div>
      <p aria-live="polite" className="mt-1 text-xs text-muted" role="status">{feedback}</p>
      <ResourceSources sources={link.sources} />
    </div>
  );
}
