"use client";

import type { ReactNode } from "react";

import {
  PRESENCE_LABELS,
  PRESENCE_TONE,
  type PresenceIndicator,
} from "../../lib/presence/domain/indicator";
import { usePresence } from "./presence-provider";
import { UserAvatar } from "./user-avatar";

const SIZE = {
  xs: "h-[7px] w-[7px]",
  sm: "h-2 w-2",
  md: "h-2.5 w-2.5",
  lg: "h-3 w-3",
};

const OVERLAY_POSITION: Record<keyof typeof SIZE, string> = {
  xs: "-right-px -bottom-px",
  sm: "right-0 bottom-0",
  md: "right-0 bottom-0",
  lg: "right-0 bottom-0",
};
const BADGE_TONE: Record<PresenceIndicator, string> = {
  ONLINE: "border-success/30 bg-success/10 text-success",
  BUSY: "border-warning/30 bg-warning/10 text-warning",
  ON_BREAK: "border-border bg-white/[0.04] text-muted",
  ABSENT: "border-danger/30 bg-danger/10 text-danger",
  IDLE: "border-accent/35 bg-accent/12 text-accent",
};

const LABEL_TONE: Record<PresenceIndicator, string> = {
  ONLINE: "text-success",
  BUSY: "text-warning",
  ON_BREAK: "text-muted",
  ABSENT: "text-danger",
  IDLE: "text-accent",
};
function inlineGlowClass(status: PresenceIndicator): string {
  if (status === "ONLINE") {
    return "presence-glow-online";
  }
  if (status === "BUSY") {
    return "presence-glow-busy";
  }
  if (status === "IDLE") {
    return "presence-glow-idle";
  }
  if (status === "ABSENT") {
    return "presence-glow-absent";
  }
  return "";
}

function overlayShinyClass(status: PresenceIndicator): string {
  if (status === "ONLINE") {
    return "presence-pip-shiny-online";
  }
  if (status === "BUSY") {
    return "presence-pip-shiny-busy";
  }
  if (status === "ON_BREAK") {
    return "presence-pip-shiny-break";
  }
  if (status === "IDLE") {
    return "presence-pip-shiny-idle";
  }
  return "presence-pip-shiny-absent";
}

export function PresenceMark({
  overlay = false,
  size = "sm",
  userId,
}: {
  overlay?: boolean;
  size?: keyof typeof SIZE;
  userId: string;
}) {
  const status = usePresence(userId);
  if (!status) {
    return null;
  }

  if (overlay) {
    return (
      <span
        aria-label={PRESENCE_LABELS[status]}
        className={`presence-pip-overlay rounded-full ${SIZE[size]} ${overlayShinyClass(status)} ${
          status === "ONLINE" ? "presence-pulse-subtle" : ""
        } ${OVERLAY_POSITION[size]}`}
        data-presence-status={status}
        role="img"
        title={PRESENCE_LABELS[status]}
      />
    );
  }

  return (
    <span
      aria-label={PRESENCE_LABELS[status]}
      className={`inline-block shrink-0 rounded-full ${SIZE[size]} ${PRESENCE_TONE[status]} ${
        status === "ONLINE" ? "presence-pulse" : ""
      } ${inlineGlowClass(status)}`}
      data-presence-status={status}
      role="img"
      title={PRESENCE_LABELS[status]}
    />
  );
}

export function PresenceAvatar({
  children,
  className,
  pipSize = "sm",
  userId,
}: {
  children: ReactNode;
  className?: string;
  pipSize?: keyof typeof SIZE;
  userId: string;
}) {
  return (
    <span
      className={`presence-avatar-wrap relative inline-grid h-fit w-fit shrink-0 ${className ?? ""}`}
    >
      <span className="presence-avatar-ring">{children}</span>
      <PresenceMark overlay size={pipSize} userId={userId} />
    </span>
  );
}

export function PersonName({
  className,
  name,
  userId,
}: {
  className?: string;
  name: string;
  userId: string;
}) {
  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1.5 ${className ?? ""}`}
    >
      <PresenceAvatar pipSize="xs" userId={userId}>
        <UserAvatar
          className="h-5 w-5 rounded-full text-[8px]"
          name={name}
          size={20}
          userId={userId}
        />
      </PresenceAvatar>
      <span className="truncate">{name}</span>
    </span>
  );
}

export function PresenceLabel({
  className,
  fallback,
  prefix,
  userId,
}: {
  className?: string;
  fallback?: string;
  prefix?: ReactNode;
  userId: string;
}) {
  const status = usePresence(userId);
  if (!status && !fallback) {
    return null;
  }
  return (
    <span
      className={`${className ?? ""} ${status ? LABEL_TONE[status] : ""}`}
      data-presence-status={status ?? undefined}
    >
      {prefix}
      {status ? PRESENCE_LABELS[status] : fallback}
    </span>
  );
}

export function PresenceBadge({
  className,
  userId,
}: {
  className?: string;
  userId: string;
}) {
  const status = usePresence(userId);
  if (!status) {
    return null;
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${BADGE_TONE[status]} ${className ?? ""}`}
      data-presence-status={status}
    >
      <PresenceMark size="xs" userId={userId} />
      {PRESENCE_LABELS[status]}
    </span>
  );
}
