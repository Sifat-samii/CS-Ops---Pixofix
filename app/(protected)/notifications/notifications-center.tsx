"use client";

import type { NotificationType } from "../../../generated/prisma/client";
import { Bell, CalendarDays, Check, Clock3, Inbox, MessageSquare, Search, Shield, Ticket, UserCheck, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { MarkNotificationReadButton } from "./mark-read-button";

export type NotificationRecord = {
  id: string;
  ticketId: string | null;
  title: string;
  body: string;
  type: NotificationType;
  readAt: string | null;
  createdAt: string;
};

type TypeMeta = {
  icon: typeof Bell;
  label: string;
  tone: string;
};

const typeMeta: Record<NotificationType, TypeMeta> = {
  ASSIGNMENT: { label: "Assignment", icon: UserCheck, tone: "bg-accent/12 text-accent" },
  CUSTOMER_REPLY: { label: "Customer reply", icon: MessageSquare, tone: "bg-success/12 text-success" },
  SLA_BREACH: { label: "SLA alert", icon: Clock3, tone: "bg-danger/12 text-danger" },
  MENTION: { label: "Mention", icon: Users, tone: "bg-violet-500/12 text-violet-600 dark:text-violet-300" },
  HANDOVER: { label: "Handover", icon: Ticket, tone: "bg-amber-500/12 text-amber-700 dark:text-amber-300" },
  PROFILE_EDIT_REQUEST: { label: "Profile request", icon: UserCheck, tone: "bg-cyan-500/12 text-cyan-700 dark:text-cyan-300" },
  TICKET_UPDATE: { label: "Ticket update", icon: Ticket, tone: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-300" },
  SYSTEM: { label: "System", icon: Shield, tone: "bg-slate-500/12 text-slate-600 dark:text-slate-300" },
};

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function NotificationsCenter({ focusedNotificationId, notifications }: { focusedNotificationId?: string; notifications: NotificationRecord[] }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<NotificationType | "ALL">("ALL");
  const [status, setStatus] = useState<"ALL" | "UNREAD" | "READ">("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    if (!focusedNotificationId) return;
    document.getElementById(`notification-${focusedNotificationId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusedNotificationId]);

  const todayKey = new Date().toDateString();
  const unreadCount = notifications.filter((notification) => !notification.readAt).length;
  const todayCount = notifications.filter((notification) => new Date(notification.createdAt).toDateString() === todayKey).length;
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const start = startDate ? new Date(`${startDate}T00:00:00`) : null;
    const end = endDate ? new Date(`${endDate}T23:59:59.999`) : null;
    return notifications.filter((notification) => {
      const createdAt = new Date(notification.createdAt);
      const matchesSearch = !needle || [notification.title, notification.body, typeMeta[notification.type].label]
        .some((value) => value.toLowerCase().includes(needle));
      const matchesType = type === "ALL" || notification.type === type;
      const matchesStatus = status === "ALL" || (status === "UNREAD" ? !notification.readAt : Boolean(notification.readAt));
      const matchesStart = !start || createdAt >= start;
      const matchesEnd = !end || createdAt <= end;
      return matchesSearch && matchesType && matchesStatus && matchesStart && matchesEnd;
    });
  }, [endDate, notifications, query, startDate, status, type]);

  function clearFilters() {
    setQuery("");
    setType("ALL");
    setStatus("ALL");
    setStartDate("");
    setEndDate("");
  }

  const hasFilters = query || type !== "ALL" || status !== "ALL" || startDate || endDate;

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Notification overview">
        <OverviewCard icon={Inbox} label="All notifications" value={notifications.length} />
        <OverviewCard accent icon={Bell} label="Unread" value={unreadCount} />
        <OverviewCard icon={CalendarDays} label="Received today" value={todayCount} />
      </section>

      <section className="ui-panel overflow-hidden p-0">
        <div className="border-b border-border p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div>
              <h2 className="text-base font-semibold">Notification inbox</h2>
              <p className="mt-1 text-sm text-muted">Search and review your complete notification history.</p>
            </div>
            <p className="text-sm text-muted"><span className="font-semibold text-text-primary">{filtered.length}</span> shown</p>
          </div>

          <div className="mt-4 grid gap-3 xl:grid-cols-[minmax(0,1fr)_170px_150px_150px_150px]">
            <label className="relative block">
              <span className="sr-only">Search notifications</span>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" size={16} />
              <input className="ui-field w-full py-2.5 pr-3 pl-9 text-sm" onChange={(event) => setQuery(event.target.value)} placeholder="Search title, message, or type..." type="search" value={query} />
            </label>
            <FilterSelect label="Type" onChange={(value) => setType(value as NotificationType | "ALL")} value={type}>
              <option value="ALL">All types</option>
              {Object.entries(typeMeta).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
            </FilterSelect>
            <FilterSelect label="Status" onChange={(value) => setStatus(value as "ALL" | "UNREAD" | "READ")} value={status}>
              <option value="ALL">All status</option>
              <option value="UNREAD">Unread</option>
              <option value="READ">Read</option>
            </FilterSelect>
            <DateField label="From" onChange={setStartDate} value={startDate} />
            <DateField label="To" onChange={setEndDate} value={endDate} />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <FilterPill active={status === "ALL"} onClick={() => setStatus("ALL")}>All</FilterPill>
            <FilterPill active={status === "UNREAD"} onClick={() => setStatus("UNREAD")}>Unread {unreadCount ? `(${unreadCount})` : ""}</FilterPill>
            {Object.entries(typeMeta).slice(0, 5).map(([value, meta]) => <FilterPill active={type === value} key={value} onClick={() => setType(value as NotificationType)}>{meta.label}</FilterPill>)}
            {hasFilters ? <button className="ml-auto inline-flex items-center gap-1.5 text-xs font-medium text-muted transition hover:text-text-primary" onClick={clearFilters} type="button"><X aria-hidden size={13} />Clear filters</button> : null}
          </div>
        </div>

        {filtered.length ? (
          <ul className="divide-y divide-border">
            {filtered.map((notification) => <NotificationRow focused={notification.id === focusedNotificationId} key={notification.id} notification={notification} />)}
          </ul>
        ) : (
          <div className="grid min-h-64 place-items-center px-6 text-center">
            <div><span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-muted/15 text-muted"><Search aria-hidden size={19} /></span><h3 className="mt-4 text-sm font-semibold">No matching notifications</h3><p className="mt-1 text-sm text-muted">Try adjusting your search or filters.</p>{hasFilters ? <button className="ui-btn mt-4 px-3 py-2 text-xs" onClick={clearFilters} type="button">Clear filters</button> : null}</div>
          </div>
        )}
      </section>
    </div>
  );
}

function NotificationRow({ focused, notification }: { focused: boolean; notification: NotificationRecord }) {
  const meta = typeMeta[notification.type];
  const Icon = meta.icon;
  const createdAt = new Date(notification.createdAt);
  return <li className={`group relative flex gap-3 px-4 py-4 transition sm:gap-4 sm:px-5 ${focused ? "bg-accent/10 ring-1 ring-inset ring-accent/35" : notification.readAt ? "bg-card" : "bg-accent/[0.035] hover:bg-accent/[0.065]"}`} id={`notification-${notification.id}`}>
    {!notification.readAt ? <span className="absolute top-5 left-1.5 h-2 w-2 rounded-full bg-accent" /> : null}
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${meta.tone}`}><Icon aria-hidden size={17} /></span>
    <div className="min-w-0 flex-1">
      <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2"><h3 className="truncate text-sm font-semibold text-text-primary">{notification.title}</h3><span className="rounded-full border border-border bg-elevated px-2 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-muted uppercase">{meta.label}</span></div>
        <time className="shrink-0 text-xs text-muted" dateTime={notification.createdAt}>{dateFormatter.format(createdAt)}</time>
      </div>
      <p className="mt-1.5 max-w-4xl text-sm leading-6 text-muted">{notification.body}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {notification.ticketId ? <a className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent transition hover:underline" href={`/workspace/tickets/${notification.ticketId}`}><Ticket aria-hidden size={13} />Open ticket</a> : null}
        {notification.readAt ? <span className="inline-flex items-center gap-1.5 text-xs text-muted"><Check aria-hidden size={13} />Read</span> : <MarkNotificationReadButton notificationId={notification.id} />}
      </div>
    </div>
  </li>;
}

function OverviewCard({ accent = false, icon: Icon, label, value }: { accent?: boolean; icon: typeof Bell; label: string; value: number }) {
  return <div className="ui-panel flex items-center gap-3 p-4"><span className={`grid h-10 w-10 place-items-center rounded-xl ${accent ? "bg-accent text-white shadow-sm" : "bg-accent/10 text-accent"}`}><Icon aria-hidden size={18} /></span><div><p className="text-2xl font-bold tracking-tight">{value}</p><p className="text-xs text-muted">{label}</p></div></div>;
}

function FilterPill({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return <button className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${active ? "bg-accent text-white shadow-sm" : "bg-elevated text-muted hover:bg-hover-fill hover:text-text-primary"}`} onClick={onClick} type="button">{children}</button>;
}

function FilterSelect({ children, label, onChange, value }: { children: React.ReactNode; label: string; onChange: (value: string) => void; value: string }) {
  return <label className="block"><span className="sr-only">{label}</span><select aria-label={label} className="ui-field w-full py-2.5 text-sm" onChange={(event) => onChange(event.target.value)} value={value}>{children}</select></label>;
}

function DateField({ label, onChange, value }: { label: string; onChange: (value: string) => void; value: string }) {
  return <label className="block"><span className="sr-only">{label}</span><input aria-label={`${label} date`} className="ui-field w-full py-2.5 text-sm" onChange={(event) => onChange(event.target.value)} type="date" value={value} /></label>;
}