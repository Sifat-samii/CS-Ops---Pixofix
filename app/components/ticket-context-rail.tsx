"use client";

import { BookOpen, Bot, History, Paperclip, User } from "lucide-react";
import type { ComponentType } from "react";

export const TICKET_CONTEXT_RAIL_APPS = [
  { id: "client", label: "Client details", Icon: User },
  { id: "ai", label: "AI assist", Icon: Bot },
  { id: "knowledge", label: "Knowledge base", Icon: BookOpen },
  { id: "attachments", label: "Attachments", Icon: Paperclip },
  { id: "activity", label: "Activity", Icon: History },
] as const;

export type TicketContextRailAppId =
  (typeof TICKET_CONTEXT_RAIL_APPS)[number]["id"];

export function TicketContextRail({
  activeApp,
  drawerOpen,
  onSelect,
}: {
  activeApp: TicketContextRailAppId;
  drawerOpen: boolean;
  onSelect: (id: TicketContextRailAppId) => void;
}) {
  return (
    <nav
      aria-label="Ticket context"
      className="flex w-10 shrink-0 flex-col items-center gap-1 border-l border-border bg-surface py-2 shadow-[-4px_0_12px_rgb(15_23_42_/_0.04)]"
    >
      {TICKET_CONTEXT_RAIL_APPS.map((app) => (
        <ContextRailButton
          Icon={app.Icon}
          key={app.id}
          label={app.label}
          selected={drawerOpen && activeApp === app.id}
          onSelect={() => onSelect(app.id)}
        />
      ))}
    </nav>
  );
}

function ContextRailButton({
  Icon,
  label,
  selected,
  onSelect,
}: {
  Icon: ComponentType<{ "aria-hidden"?: boolean; size?: number }>;
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      aria-current={selected ? "true" : undefined}
      aria-label={label}
      aria-pressed={selected}
      className={`grid size-8 place-items-center rounded-md ${
        selected
          ? "bg-accent/15 text-accent shadow-sm"
          : "text-muted hover:bg-hover-fill hover:text-text-primary"
      }`}
      onClick={onSelect}
      type="button"
    >
      <Icon aria-hidden size={16} />
    </button>
  );
}
