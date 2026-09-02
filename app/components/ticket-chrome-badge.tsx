import type { ReactNode } from "react";

export function TicketChromeBadge({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded px-1.5 py-px text-[10px] font-semibold leading-4 shadow-[0_1px_2px_rgb(15_23_42_/_0.12)] ${className}`}
    >
      {children}
    </span>
  );
}
