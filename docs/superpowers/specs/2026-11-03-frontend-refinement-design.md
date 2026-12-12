# TUUO frontend audit and refinement

Date: 2026-11-03 (Asia/Dhaka)

## Intent and approach

Improve everyday support and team operations while preserving TUUO's identity, compact workspace chrome, domain language, and documented role contracts. The user selected **Refine the existing product** over a broader visual redesign or a report-only audit.

Alternatives considered: a visual redesign would replace established layouts and require new product/brand decisions; a report-only pass would leave verified task failures unresolved. Refinement uses the existing tokens, components, data, and actions and repairs evidenced issues first.

## Evidence and scope

Audit the current dirty working tree, rather than an older committed version. Preserve all pre-existing edits. Use the repository's isolated PGlite test server and seeded Admin/Executive accounts. No operational database changes or client emails are part of this work.

The audit combines Impeccable technical dimensions and UX heuristics, Design Taste app-screen rules, current Web Interface Guidelines, Vercel React performance rules, Playwright browser checks, and current Context7/installed Next.js documentation. Record route coverage and all limitations in a separate audit report.

## Proposed refinements

1. **Readable themes:** preserve Gmail's plaintext typography and #222 body on a light email-paper surface, including in dark mode; pair sender, time, link and signature colors with that surface. Give primary button fills their own contrast-safe token. Bind Tailwind dark variants to the app's `data-theme` setting so system preferences do not override the user's choice. Keep all status meanings.
2. **Ticket workspace on smaller screens:** keep the existing three desktop panes and viewport height. Below the existing desktop breakpoint, show one region at a time with clearly labeled Conversation, Properties, and Client context controls. Open Conversation by default. Reserve scrolling space for the thread and make the reply editor and submit footer fully reachable. Do not change ticket tabs, reply delivery rules, CC, drafts, attachment permissions, or follower restrictions.
3. **Responsive roster:** let the calendar use the available phone/tablet width, with its horizontal scrolling contained inside the calendar. Move the People panel below the grid when space is insufficient. Add a compact labeled assignment form and an explicit remove control for existing assignments, reusing the same server actions/guards as drag and drop. Keep drag and drop on desktop and preserve start-date/shift/Now/overtime rules.
4. **Keyboard assignment and compact data tables:** make selecting an assignment card work with Tab plus Enter/Space, expose its selected state, and retain the existing Assign/Reassign footer and ticket links. Repair the verified clipped User Management and Attendance tables with contained scrolling and usable minimum column widths; retain all columns and actions.
5. **Accessible navigation and dialogs:** add a skip-to-content link, descriptive document titles derived from existing page/ticket titles, focus entry/containment/restoration and Escape handling for mobile navigation and the audited modal forms. Background content must be inert while modal dialogs are open. Use native dialog behavior or a small shared primitive; preserve existing content and server actions. Popovers remain nonmodal.
6. **Clear forms and feedback:** label Views filters, executive leave fields, client contact rows and other verified unnamed controls. Connect error/help messages to relevant controls where practical. Explain why an executive cannot Claim while outside an eligible shift. Preserve the existing Claim-first contract.
7. **Efficient rendering:** defer the spreadsheet parser until roster file import, parallelize independent Messages route reads, and address verified stale-request/focus feedback issues in global search. No dependency upgrades, new UI framework, speculative memoization, or unmeasured speed claims.

The user approved this implementation scope on 2026-11-03 and subsequently requested completion of the final correction and verification plan. The builder may settle small spacing, naming, breakpoint and component-extraction details consistently with the incumbent system; a replacement visual direction or domain change requires a separate decision.

## Acceptance and verification

- Read email text and normal-size primary-button labels meet 4.5:1 contrast in both themes; attendance follows the chosen app theme.
- At 390×844, 768×1024 and 1440×900, ticket properties, conversation, reply editor and client context are reachable, with no page-level horizontal overflow.
- Roster assignment and removal can be completed with keyboard or taps, with the same validation/authorization as drag and drop.
- Keyboard users can select Assignment cards, enter/exit modal dialogs, return to their trigger, and skip repeated navigation.
- Audited form controls have accessible names; unavailable Claim actions give an actionable reason.
- Existing role-based DOM exclusions and server authorization remain intact. Existing unit/integration checks relevant to touched areas and targeted Playwright regressions pass; run lint/typecheck and report unrelated baseline failures honestly.
- Save before/after screenshots and route-matrix evidence; run Design Taste app checks, interpret incumbent-brand exceptions explicitly, and rerun the Impeccable detector on changed UI only after implementation.

## Exclusions and risks

No rebrand, business-rule rewrite, portal-mail activation, production deployment, data migration, or modification of unrequested operational integrations. Browser evidence is Chromium with emulated viewports and keyboard/tap input, not a physical-device certification or full screen-reader certification. Seeded data exercises representative workflows but cannot prove production-scale speed or all historical records.

The working tree already contains broad ongoing changes. Keep patches localized, review the final diff against the initial inventory, and remove only temporary configuration changes caused by this audit's server.
