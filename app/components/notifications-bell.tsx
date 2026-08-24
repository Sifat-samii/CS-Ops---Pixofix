"use client";

import { Bell, Clock3, MessageSquare, Shield, Ticket, UserCheck, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const POLL_MS = 10_000;

type RecentNotification = {
  id: string;
  ticketId: string | null;
  title: string;
  body: string;
  type: string;
  readAt: string | null;
  createdAt: string;
};

const typeIcon = {
  ASSIGNMENT: UserCheck,
  CUSTOMER_REPLY: MessageSquare,
  SLA_BREACH: Clock3,
  MENTION: Users,
  HANDOVER: Ticket,
  PROFILE_EDIT_REQUEST: UserCheck,
  TICKET_UPDATE: Ticket,
  SYSTEM: Shield,
} as const;

const typeLabel: Record<string, string> = {
  ASSIGNMENT: "Assignment",
  CUSTOMER_REPLY: "Customer reply",
  SLA_BREACH: "SLA alert",
  MENTION: "Mention",
  HANDOVER: "Handover",
  PROFILE_EDIT_REQUEST: "Profile request",
  TICKET_UPDATE: "Ticket update",
  SYSTEM: "System",
};

export function NotificationsBell({ count }: { count: number }) {
  const [liveCount, setLiveCount] = useState(count);
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<RecentNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function pull() {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/notifications/unread-count", { cache: "no-store" });
        if (!response.ok || cancelled) return;
        const data: unknown = await response.json();
        if (typeof data === "object" && data !== null && "count" in data && typeof data.count === "number" && Number.isFinite(data.count)) setLiveCount(data.count);
      } catch {
        // Keep the last known count if polling fails.
      }
    }
    void pull();
    const timer = window.setInterval(pull, POLL_MS);
    document.addEventListener("visibilitychange", pull);
    return () => { cancelled = true; window.clearInterval(timer); document.removeEventListener("visibilitychange", pull); };
  }, []);

  useEffect(() => {
    function closeOnOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) { if (event.key === "Escape") setOpen(false); }
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("mousedown", closeOnOutsideClick); document.removeEventListener("keydown", closeOnEscape); };
  }, []);

  async function toggleMenu() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (!nextOpen) return;
    setLoading(true);
    try {
      const response = await fetch("/api/notifications/recent", { cache: "no-store" });
      const data: unknown = await response.json();
      if (response.ok && typeof data === "object" && data !== null && "notifications" in data && Array.isArray(data.notifications)) setRecent(data.notifications as RecentNotification[]);
    } finally {
      setLoading(false);
    }
  }

  const label = liveCount > 0 ? `Notifications, ${liveCount} unread` : "Notifications";
  return <div className="relative" ref={menuRef}>
    <button aria-expanded={open} aria-haspopup="dialog" aria-label={label} className="ui-icon-btn relative" onClick={() => void toggleMenu()} type="button">
      <Bell aria-hidden size={15} />
      {liveCount > 0 ? <span aria-hidden className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-4 text-white">{liveCount > 99 ? "99+" : liveCount}</span> : null}
    </button>
    {open ? <section aria-label="Recent notifications" className="absolute top-[calc(100%+10px)] right-0 z-50 w-[min(25rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
      <div className="flex items-center justify-between border-b border-border px-4 py-3"><div><h2 className="text-sm font-semibold">Recent notifications</h2><p className="mt-0.5 text-xs text-muted">{liveCount ? `${liveCount} unread` : "You’re all caught up"}</p></div><Link className="text-xs font-semibold text-accent hover:underline" href="/notifications" onClick={() => setOpen(false)}>View all</Link></div>
      <div className="max-h-[26rem] overflow-y-auto p-1.5">
        {loading ? <div className="px-3 py-8 text-center text-sm text-muted">Loading recent notifications…</div> : recent.length ? <ul>{recent.map((notification) => <RecentRow key={notification.id} notification={notification} onOpen={() => setOpen(false)} />)}</ul> : <div className="px-3 py-8 text-center"><Bell aria-hidden className="mx-auto text-muted" size={20} /><p className="mt-2 text-sm font-medium">No notifications yet</p></div>}
      </div>
    </section> : null}
  </div>;
}

function RecentRow({ notification, onOpen }: { notification: RecentNotification; onOpen: () => void }) {
  const Icon = typeIcon[notification.type as keyof typeof typeIcon] ?? Shield;
  return <li><Link className={`group relative block rounded-xl px-3 py-3 transition hover:bg-hover-fill ${notification.readAt ? "" : "bg-accent/[0.04]"}`} href={`/notifications?notification=${encodeURIComponent(notification.id)}`} onClick={onOpen}><div className="flex gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent"><Icon aria-hidden size={14} /></span><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate text-sm font-medium text-text-primary">{notification.title}</span>{!notification.readAt ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" /> : null}</span><span className="mt-0.5 block truncate text-xs text-muted">{notification.body}</span><span className="mt-1 block text-[11px] text-muted">{typeLabel[notification.type] ?? "System"} · {new Date(notification.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span></span></div><span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md bg-card px-2 py-1 text-[10px] font-semibold text-accent opacity-0 shadow-sm ring-1 ring-border transition group-hover:opacity-100 group-focus-visible:opacity-100">Open Notification</span></Link></li>;
}