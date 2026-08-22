"use client";

import type { ReactNode } from "react";

import {
  PRESENCE_LABELS,
  PRESENCE_TONE,
  type PresenceIndicator,
} from "../../lib/presence/domain/indicator";
import { usePresence } from "./presence-provider";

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

function inlineGlowClass(status: PresenceIndicator): string {
  if (status === "ONLINE") {
    return "presence-glow-online";
  }
  if (status === "BUSY") {
    return "presence-glow-busy";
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
      className={`presence-avatar-wrap relative inline-grid shrink-0 ${className ?? ""}`}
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
      <PresenceMark userId={userId} />
      <span className="truncate">{name}</span>
    </span>
  );
}
