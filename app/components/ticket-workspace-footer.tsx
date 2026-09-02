"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const TicketWorkspaceFooterContext = createContext<HTMLElement | null>(
  null,
);

export function TicketWorkspaceFooterPortal({ children }: { children: ReactNode }) {
  const target = useContext(TicketWorkspaceFooterContext);
  if (!target) {
    return <div className="border-t border-border bg-background/25">{children}</div>;
  }
  return createPortal(children, target);
}
