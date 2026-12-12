# TUUO Frontend Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Repair verified frontend usability, accessibility, theme, responsive and rendering issues while preserving the existing product.

**Architecture:** Reuse the incumbent token system and server actions. Add a shared accessible modal primitive, responsive ticket pane controls and a tap/keyboard roster form; make localized changes elsewhere.

**Tech Stack:** Installed Next.js 16.3.5, React 19, Tailwind CSS 4, TypeScript, Vitest, Playwright CLI/test.

**Spec:** docs/superpowers/specs/2026-11-03-frontend-refinement-design.md (approved 2026-11-03).

## Global Constraints

- Preserve pre-existing dirty work, TUUO identity, role/authorization rules and domain terminology.
- Work in place as approved in the design; do not commit or move the user's broad ongoing changes.
- Use isolated seeded test data; no operational database, mail, deployment or dependency changes.
- No replacement visual direction or speculative speed claims.

## Review Focus

- Small screens and 200% zoom must keep task controls reachable.
- Modal Escape, Tab wrapping, background isolation and focus restoration must work.
- Switching ticket panes must preserve drafts and keep footer controls attached to the composer.
- Roster tap actions must retain server guards and start-date semantics.
- Async search responses must not overwrite a newer query or leave a stale pending state.

### Task 1: Shared theme and keyboard foundations

Files: globals.css, app-shell.tsx, shared modal.tsx; modal callers in team-user-management, create-holiday-button, edit-leave-limits-button, overtime-board, roster-board; page-title.ts and shell title integration.

Interfaces: `Modal({children,onClose,title,subtitle})` shared native dialog; existing `resolveShellPageTitle` supplies descriptive title.

- [x] Capture failing browser assertions for mobile-nav Escape/focus, modal focus entry/restoration and title uniqueness.
- [x] Add native dialog semantics and modal caller reuse; add skip link and page-aware titles.
- [x] Add paired contrast-safe button/letter tokens and data-theme dark variant; preserve the incumbent palette.
- [x] Verify keyboard behavior and measured contrast in both themes.

### Task 2: Reachable ticket workspace

Files: ticket-workspace-shell.tsx, ticket-detail-workspace.tsx, ticket-thread.tsx.

Interfaces: existing left/center/right/more ReactNode slots, existing composer/footer portal and draft state; no server action changes.

- [x] Capture failing phone assertions for visible reply editor and reachable properties.
- [x] Add compact pane buttons with Conversation default, contained scrolling and stable center sizing; preserve all three desktop panes.
- [x] Pair inbound Gmail plaintext with light paper and readable metadata in both themes.
- [x] Verify phone/tablet/desktop, pane switching with a draft, internal note/follower behavior and collapsed composer.

### Task 3: Accessible assignment and roster

Files: assignment-board.tsx, roster-board.tsx.

Interfaces: reuse `assignRosterSlotAction(previous,FormData)` and `unassignRosterSlotAction(previous,FormData)`; no authorization/validation changes.

- [x] Capture failing keyboard card-selection and roster phone-width/assignment-form assertions.
- [x] Add keyboard card selection, responsive People stacking and labeled native roster assignment/removal controls.
- [x] Verify assign/remove with seeded data and rejection feedback; preserve drag behavior, shifts/Now and holiday rules.

### Task 4: Forms, feedback, tables and efficient loading

Files: ticket-views-filters.tsx, leave-requests.tsx, client-form.tsx, desk-claim-rail.tsx, desk-play-controls.tsx, attendance-board.tsx, team-user-management.tsx, global-search.tsx, workspace/[section]/page.tsx, roster-board.tsx.

Interfaces: unchanged GET query names and server actions; dynamically import existing spreadsheet reader only on file selection.

- [x] Capture failing accessible-name, clipped-table and stale-search-response assertions.
- [x] Label verified fields, explain unavailable Claim, contain table overflow, guard search responses/focus, parallelize independent Messages reads and defer spreadsheet parsing.
- [x] Verify accessible names, phone columns/actions and search cancellation/recovery in the browser.

### Task 5: Final audit, checks and independent review

Files: tests/e2e/frontend-refinement.spec.ts, docs/audits/2026-11-03-frontend-ui-ux-audit.md, this plan and scratch evidence.

- [x] Add meaningful Playwright regressions for the repaired task failures; run on the isolated server and compare against captured before failures.
- [x] Run lint, typecheck, unit tests, relevant integration tests, targeted existing e2e and build; record exact results and baseline limitations.
- [x] Save after screenshots at 390/768/1440; run Design Taste source/browser checks and Impeccable changed-target detector, contextualizing incumbent identity exceptions.
- [x] Request one fresh-context code review of this task's diff; resolve important findings and verify again.
- [x] Remove only audit-added Next type include entries, stop audit server/browser, and deliver report plus concise implemented-result summary.

## Execution ledger

- Design and implementation approved by user; native execution selected to keep related shell changes in one context. Independent A/B audit and builder check completed.
- Pre-flight: shared Modal contract belongs to Task1; Task3 roster and Task4 parser changes share roster-board.tsx and execute sequentially.
- Baseline lint/typecheck passed. Before evidence saved under .scratch/ui-audit. Audit-only screenshot caret injection caused hydration warnings; excluded from product findings.
- Ruling: preserve the current working tree in place and leave changes uncommitted because the approved audit targets broad ongoing local work; a clean worktree would omit that work.


## Completion record — 2026-11-03

- Tasks 1–5 complete within the audit coverage documented in docs/audits/2026-11-03-frontend-ui-ux-audit.md.
- Final browser suite: 42 passed, including 14 refinement cases. The managed server used a fresh isolated database; Playwright's final result is passed with zero failed tests. PowerShell marked test-server stderr as a native-command error; the report preserves the PostgreSQL/development-stream warnings rather than claiming clean runtime logs.
- Final unit suite: 102 files / 587 passed. Recorded integration suite: 39 files / 277 passed, 3 skipped; the final changes after that run affected layout/classes only.
- Final lint, typecheck, typecheck after configuration cleanup, and production build passed. Build completed all 42 static pages.
- Independent final source review: no Critical or Important issues; decorative holiday-icon motion was removed. Earlier review findings on the role values and compact-height layout were fixed and covered by real browser behavior.
- Ruling: Attendance already contains a working inner table scroller, so preserve it rather than change it based on a screenshot alone. No cost to workflow; remaining touch/screen-reader coverage is explicitly limited.
- Ruling: use the same scroll fallback at phone widths ≤639px as at heights ≤650px; wrapped To/CC/toolbars can otherwise consume the 208px desktop cap. Desktop behavior remains unchanged; the phone prioritizes a fully reachable composer with a 12rem thread.
- Final geometry: explicit minmax(0,1fr) conversation column and min-width zero keep a 366px editor within a 390px phone pane. The initial short-window tests reproduced 33% and zero editor visibility; the final tests require 95% visibility and preserve drafts.
- Final design checks: Impeccable 3 contextual warnings; Design Taste source 2 retained incumbent-brand gradient failures / 34 warnings; login browser inspector 3 contextual warnings. Exceptions and remaining recommendations are documented, not silently counted as clean passes.
- Cleanup: removed only the two audit-added port-3004 type includes; retained all older user configuration. Audit browsers closed and port 3004 has no listener. Browser artifacts moved into the ignored .scratch/ui-audit/playwright-cli-artifacts directory.
- Preserved all pre-existing local work. No commits, merges, deployment, operational migrations, or client mail. Existing Markdown hard-break whitespace in the user's previously modified specs was left intact.
