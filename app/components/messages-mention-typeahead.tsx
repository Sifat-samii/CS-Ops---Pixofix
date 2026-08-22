"use client";

import { avatarColor, personInitials } from "../../lib/team/server/presenters";
import type { MentionOption } from "../../lib/messages/domain";

export function MessagesMentionTypeahead({
  activeIndex,
  onPick,
  options,
}: {
  activeIndex: number;
  onPick: (insert: string) => void;
  options: MentionOption[];
}) {
  if (options.length === 0) {
    return (
      <div
        className="absolute bottom-full z-50 mb-1 w-full overflow-hidden rounded-lg border border-border bg-elevated p-3 shadow-lg"
        role="status"
      >
        <p className="text-sm text-muted">No matching members</p>
      </div>
    );
  }

  return (
    <ul
      className="absolute bottom-full z-50 mb-1 max-h-52 w-full overflow-y-auto rounded-lg border border-border bg-elevated p-1 shadow-lg"
      role="listbox"
    >
      <li aria-hidden className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
        Mention someone
      </li>
      {options.map((option, index) => (
        <li key={option.id}>
          <button
            aria-selected={index === activeIndex}
            className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors ${
              index === activeIndex ? "bg-hover-fill" : "hover:bg-hover-fill"
            }`}
            onMouseDown={(event) => {
              event.preventDefault();
              onPick(option.insert);
            }}
            onMouseEnter={() => {
              /* parent may wire hover via index if needed */
            }}
            role="option"
            type="button"
          >
            {option.kind === "all" ? (
              <span
                aria-hidden
                className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-accent/15 text-xs font-bold text-accent"
              >
                @
              </span>
            ) : (
              <span
                aria-hidden
                className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-[10px] font-semibold text-white"
                style={{ background: avatarColor(option.name) }}
              >
                {personInitials(option.name)}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-text-primary">
                {option.kind === "all" ? "@all" : option.name}
              </span>
              <span className="block truncate text-xs text-muted">{option.subtitle}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
