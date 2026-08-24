import { renderToStaticMarkup } from "react-dom/server";
import { createElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";

import {
  PresenceBadge,
  PresenceLabel,
  PresenceMark,
} from "../../app/components/presence-mark";
import { PresenceProvider } from "../../app/components/presence-provider";
import {
  PRESENCE_LABELS,
  type PresenceIndicator,
} from "../../lib/presence/domain/indicator";

function renderPresence(status: PresenceIndicator, child: ReactNode): string {
  return renderToStaticMarkup(
    // eslint-disable-next-line react/no-children-prop -- createElement needs the required typed prop in a non-JSX test.
    createElement(PresenceProvider, {
      children: child,
      initialStatuses: { poly: status },
    }),
  );
}

function renderIdle(child: ReactNode): string {
  return renderPresence("IDLE", child);
}

describe("Idle presence rendering", () => {
  it("renders the avatar marker with the dedicated blue Idle class", () => {
    const markup = renderIdle(
      createElement(PresenceMark, { overlay: true, userId: "poly" }),
    );

    expect(markup).toContain('data-presence-status="IDLE"');
    expect(markup).toContain("presence-pip-shiny-idle");
    expect(markup).not.toContain("presence-pip-shiny-online");
  });

  it("renders a visible Idle badge", () => {
    const markup = renderIdle(createElement(PresenceBadge, { userId: "poly" }));

    expect(markup).toContain('data-presence-status="IDLE"');
    expect(markup).toContain("Idle");
    expect(markup).toContain("bg-accent/12");
  });
});

describe("Presence label colors", () => {
  it.each([
    ["ONLINE", "text-success"],
    ["BUSY", "text-warning"],
    ["ON_BREAK", "text-muted"],
    ["ABSENT", "text-danger"],
    ["IDLE", "text-accent"],
  ] as const)(
    "renders %s text in its matching status color",
    (status, tone) => {
      const markup = renderPresence(
        status,
        createElement(PresenceLabel, { userId: "poly" }),
      );

      expect(markup).toContain(PRESENCE_LABELS[status]);
      expect(markup).toContain(tone);
    },
  );
});
