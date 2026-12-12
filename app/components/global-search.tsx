"use client";

import {
  BookOpen,
  Building2,
  FileText,
  Loader2,
  MessageSquare,
  Search,
  Ticket,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

type Category = "Page" | "Ticket" | "Client" | "SOP" | "Message" | "Team member";
type Result = { id: string; category: Category; title: string; subtitle: string; href: string };

const ICONS: Record<Category, LucideIcon> = {
  Page: FileText,
  Ticket,
  Client: Building2,
  SOP: BookOpen,
  Message: MessageSquare,
  "Team member": User,
};
const CATEGORIES = new Set(Object.keys(ICONS));

export function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const resultsId = useId();

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    function closeSearch() {
      requestRef.current?.abort();
      requestRef.current = null;
      setOpen(false);
      setLoading(false);
    }
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) closeSearch();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && rootRef.current?.contains(document.activeElement)) {
        closeSearch();
        searchButtonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      requestRef.current?.abort();
    };
  }, []);

  function close() {
    requestRef.current?.abort();
    requestRef.current = null;
    setOpen(false);
    setLoading(false);
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = query.trim();
    if (!open) {
      setOpen(true);
      return;
    }
    if (normalized.length < 2) {
      setResults([]);
      setSearched(false);
      setError("");
      inputRef.current?.focus();
      return;
    }

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        "/api/global-search?q=" + encodeURIComponent(normalized),
        { cache: "no-store", signal: controller.signal },
      );
      if (!response.ok) throw new Error("Search failed");
      const payload: unknown = await response.json();
      if (controller.signal.aborted || requestRef.current !== controller) return;
      setResults(parseResults(payload));
      setSearched(true);
    } catch (caught) {
      if (!controller.signal.aborted && requestRef.current === controller && (caught as Error).name !== "AbortError") {
        setError("Search is unavailable right now. Please try again.");
        setResults([]);
        setSearched(true);
      }
    } finally {
      if (requestRef.current === controller) setLoading(false);
    }
  }

  return (
    <div
      className="relative h-8 w-8 shrink-0"
      ref={rootRef}
    >
      <form
        aria-label="Search across the system"
        className={
          "absolute inset-y-0 right-0 z-30 flex items-center overflow-hidden rounded-[var(--radius-md)] border " +
          "border-border bg-surface focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20 " +
          (open ? "w-52 sm:w-72 xl:w-80" : "w-8")
        }
        onSubmit={search}
        role="search"
      >
        <label className="sr-only" htmlFor="global-search-input">
          Search across the system
        </label>
        <input
          aria-controls={resultsId}
          className={
            open ? "h-8 min-w-0 flex-1 appearance-none border-0 bg-transparent pl-2.5 text-[13px] text-text-primary outline-none placeholder:text-muted focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden" : "hidden"
          }
          id="global-search-input"
          onChange={(event) => {
            requestRef.current?.abort();
            requestRef.current = null;
            setLoading(false);
            setQuery(event.target.value);
            setError("");
            setSearched(false);
          }}
          placeholder="Search tickets, clients, SOPs…"
          ref={inputRef}
          tabIndex={open ? 0 : -1}
          type="search"
          value={query}
        />
        {open && query ? (
          <button
            aria-label="Clear search"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-md)] text-muted/70 transition hover:bg-hover-fill hover:text-muted"
            onClick={() => {
              requestRef.current?.abort();
              requestRef.current = null;
              setLoading(false);
              setQuery("");
              setResults([]);
              setSearched(false);
              setError("");
              inputRef.current?.focus();
            }}
            type="button"
          >
            <X aria-hidden size={13} strokeWidth={1.5} />
          </button>
        ) : null}

        <button
          aria-label={open ? "Search across the system" : "Open system search"}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--radius-md)] text-muted transition hover:bg-hover-fill hover:text-text-primary"
          title={open ? "Search" : "Open search"}
          ref={searchButtonRef}
          aria-expanded={open}
          type="submit"
        >
          {loading
            ? <Loader2 aria-hidden className="animate-spin" size={15} />
            : <Search aria-hidden size={15} />}
        </button>
      </form>
      <span className="sr-only" role="status">{loading ? "Searching…" : searched ? `${results.length} search results` : ""}</span>

      {open && (searched || Boolean(error)) ? (
        <section
          aria-label="System search results"
          className="absolute top-[calc(100%+10px)] right-0 z-50 w-[min(28rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          id={resultsId}
        >
          <div className="border-b border-border px-4 py-2.5">
            <p className="text-xs font-semibold">Search results</p>
            <p className="mt-0.5 truncate text-[11px] text-muted">
              Across TUUO for &quot;{query.trim()}&quot;
            </p>
          </div>
          {error ? (
            <p className="px-4 py-5 text-sm text-danger" role="status">{error}</p>
          ) : results.length ? (
            <ul className="max-h-[min(32rem,calc(100vh-6rem))] overflow-y-auto p-1.5">
              {results.map((result) => (
                <ResultRow key={result.id} onOpen={close} result={result} />
              ))}
            </ul>
          ) : (
            <div className="px-4 py-7 text-center">
              <Search aria-hidden className="mx-auto text-muted" size={20} />
              <p className="mt-2 text-sm font-medium">No matches found</p>
              <p className="mt-1 text-xs text-muted">Try a broader term.</p>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}

function ResultRow({ onOpen, result }: { onOpen: () => void; result: Result }) {
  const Icon = ICONS[result.category];
  return (
    <li>
      <Link
        className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition hover:bg-hover-fill"
        href={result.href}
        onClick={onOpen}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent">
          <Icon aria-hidden size={14} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{result.title}</span>
          <span className="mt-0.5 block truncate text-[11px] text-muted">{result.subtitle}</span>
        </span>
        <span className="shrink-0 rounded-full bg-white/[0.04] px-2 py-0.5 text-[9px] font-semibold text-muted uppercase">
          {result.category}
        </span>
      </Link>
    </li>
  );
}

function parseResults(payload: unknown): Result[] {
  if (typeof payload !== "object" || payload === null || !("results" in payload)) return [];
  return Array.isArray(payload.results) ? payload.results.filter(isResult) : [];
}

function isResult(value: unknown): value is Result {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" &&
    typeof row.category === "string" &&
    CATEGORIES.has(row.category) &&
    typeof row.title === "string" &&
    typeof row.subtitle === "string" &&
    typeof row.href === "string";
}
