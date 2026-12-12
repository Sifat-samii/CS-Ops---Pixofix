# TUUO frontend and UI/UX audit

Date: 2026-11-03, Asia/Dhaka. Audited the current working tree, including the user's ongoing changes. The approved direction was refinement of the existing product. No production deployment, operational database changes, client email, dependency upgrade, or authorization changes were included.

## Result

The existing TUUO identity and desktop support workspace are coherent and appropriate for daily operations. Preserve them. The main problems were task access on small screens, keyboard access, readable theme pairs, and inconsistent form semantics. The refinements below repair those problems while retaining the existing server actions and role contracts.

The independent baseline technical assessment scored **11/20**: Accessibility 2/4, Performance 2/4, Theming 2/4, Responsive design 2/4, Implementation integrity 3/4. The independent UX assessment scored **23/40** against Nielsen's heuristics. These are baseline review judgments, not automated conformance scores. This report records specific repaired behaviors rather than claiming blanket WCAG compliance or an unmeasured performance improvement.

| Baseline UX heuristic | Score / 4 |
| --- | --- |
| Visibility of system status | 3 |
| Match with real-world language | 3 |
| User control and freedom | 2 |
| Consistency and standards | 3 |
| Error prevention | 2 |
| Recognition rather than recall | 2 |
| Flexibility and efficiency | 2 |
| Aesthetic and minimalist design | 2 |
| Error recovery | 2 |
| Help and documentation | 2 |

The review used power-user, keyboard/accessibility, and distracted-phone personas. The principal friction points were trying to write a reply without a reachable editor, assigning a roster without a drag gesture, and encountering disabled Claims without knowing the eligibility rule. The existing ownership cues, SOP guidance, drafts, and outbound-mail warning provide useful reassurance at those decision points.

## Method and coverage

| Requested skill | Applied method |
| --- | --- |
| Impeccable | Independent design and technical assessments, five technical dimensions, Nielsen heuristics, persona checks, source detector, rendered verification. |
| Design Taste Frontend | Used the **Operate/app-screen** guidance: preserve density, emphasize the job, contain tables, keep honest data, and inspect desktop/tablet/phone screenshots. Ran its source checker and three-width browser inspector. No replacement visual style was dealt because the user explicitly selected the incumbent identity. |
| Web Design Guidelines | Fetched the current rules and checked semantics, labels, keyboard/focus, overflow, theming, motion, pending/error feedback, and navigation. |
| Vercel React Best Practices | Reviewed independent server reads, conditional parser loading, state preservation, request races, polling concurrency, and thread payload/rendering limits. |
| Playwright CLI | Used separate audit browser sessions, seeded Admin/Executive accounts, route measurements, keyboard journeys, screenshots, contrast probes, and regression tests. |
| Context7 MCP | Resolved and queried official Next.js, React, and Tailwind documentation. Checked the installed Next.js 16.3.5 accessibility guidance as well. |

The Admin route inventory covered **22 routes at 1440, 768 and 390 CSS px**: Support Desk, Views, Assignment, Handover, Messages, Files; Current/History/Overtime roster; Requests/Balances/History leave; Day board/Attendance Record; Team profiles/user management; client list/detail/create; Analytics; Notifications; SOP. Executive checks covered owned tickets, queue restrictions, ticket detail, and leave requests. Representative ticket, roster, Views, Team and login screens were inspected in both themes.

Final ticket captures include **1440×900, 768×1024, 390×844, 720×450 and 640×360**. The last two represent compact windows and the CSS viewport reduction associated with 200% zoom. This is Chromium viewport/keyboard evidence; it is not physical-device, virtual-keyboard, synthesized-drag, or screen-reader certification.

## Prioritized findings and changes

| Priority | Finding and impact | Refinement |
| --- | --- | --- |
| P1 | Customer email used `#222` on a dark navy bubble, approximately 1.13:1 contrast. | `ticket-thread.tsx` now provides light email paper; scoped tokens in `globals.css` keep the body, metadata, links, empty-content fallback and file UI readable in either app theme. Gmail plaintext and signature behavior remain. |
| P1 | Phone ticket properties collapsed to a 1px box and the reply editor was clipped. | `ticket-workspace-shell.tsx` provides Conversation / Properties / Client context controls below the desktop breakpoint. Panes stay mounted, preserving drafts and the footer portal. |
| P1 | Short windows could reduce the composer to zero height. A phone could also grow the inner conversation grid to about 474px inside a 390px pane. | At heights ≤650px or phone widths ≤639px, the conversation body scrolls, the thread retains 12rem, and the composer can expand. The phone fallback also prevents wrapped To/CC/toolbars from consuming the 208px desktop composer cap. An explicit `minmax(0,1fr)` column prevents intrinsic-width clipping. Submit controls retain their separate footer. |
| P1 | The roster's fixed People rail left about 34 usable pixels for the phone calendar; assignment was drag-only. | People stacks below the calendar on narrower screens. A labeled Executive / Work date / Shift form and explicit removal buttons reuse the existing actions, holiday checks and leave-conflict confirmation. Relative drop zones contain hidden labels that previously escaped the calendar's scroll frame. |
| P1 | Assignment cards could not be selected with the keyboard to reach the assignment footer. | Cards are focusable and support Enter/Space selection. Nested ticket links retain normal navigation. Eligibility is still enforced by the existing server rules. |
| P1 | Custom forms claimed modality but left focus behind and allowed keyboard focus into the background. | Native dialog behavior now backs the shared Team, holiday, leave-limit, overtime and roster modals, plus mobile navigation. Focus enters, wraps, closes with Escape, and returns to the trigger. |
| P1 | Normal-size white primary-action text had 3.68:1 contrast in dark mode. | Added separate action-fill/hover tokens; the shared primary pair is approximately 5.17:1. Light-theme warning and success text were darkened within their existing hues. |
| P1 | Views, executive leave, and client contact controls lacked adequate persistent names. | Added names to filter controls and persistent leave/contact labels. Leave end dates cannot precede the selected start date through the native date constraint; server validation remains authoritative. |
| P1 | User Management squeezed its columns and actions into a phone-width fixed table. | The accounts table keeps usable minimum column widths inside a keyboard-focusable horizontal scroll region. Attendance already had a working inner scroller and was retained. |
| P2 | App theme and Tailwind `dark:` utilities followed different switches. | Bound the dark variant to `data-theme` and set the explicit default theme before the stored preference bootstrap. |
| P2 | Off-shift executives saw disabled Claim buttons with no explanation. | The Queue explains assigned-shift/overtime eligibility and links to the roster. Disabled Claim controls reference the explanation. Queued ticket rows remain non-links until claimed. |
| P2 | Global Search could show a response after its query was edited; its field also suppressed the focus outline. | Abort and generation checks reject obsolete results, pending state clears on editing, Escape restores trigger focus, and the form supplies a visible focus-within treatment and live status. |
| P2 | Overlapping Messages polls could restore an older message response. | Sync is single-flight, queues a refresh while busy, and aborts on cleanup. Existing visibility pause and cursor behavior remain. A delayed-response browser regression checks the concurrency boundary. |
| P2 | Roster visits eagerly loaded the spreadsheet parser; Messages independently awaited two initial reads in sequence. | The parser is imported after selecting a roster file; independent Messages rail/people reads use `Promise.all`. No production transfer-size or latency gain is claimed without profiling. |
| P2 | All browser tabs announced the same document title; repeated navigation lacked a skip target. | Page/ticket-aware titles and a focusable Skip to main content target now reuse the existing shell title system. |
| P2 | The previous blanket reduced-motion kill also removed useful feedback. | Targeted decorative animation suppression retains state feedback. Removed the holiday Plus hover rotation identified during final review. |

The initial eight behavioral regressions were observed failing before implementation. The two short-window regressions separately reproduced 33% and 0% editor visibility before correction. The intrinsic-width defect was reproduced by rendered geometry, then protected by a stricter phone visibility assertion.

## Rendered evidence

Measured in both app themes on the final email-paper context:

| Content | Contrast |
| --- | --- |
| Customer body and sender | 14.99:1 |
| Timestamp and empty-content fallback | 6.02:1 |
| Email links and Read more | 6.19:1 |

The seeded PNG deliberately contains incomplete image bytes, so its preview failure and Download fallback were inspected rather than attributed to the app. Empty-content/Read more styles were also checked with temporary DOM probes using the actual inherited component classes; these probes do not constitute end-to-end ingestion coverage of every email variant.

Final geometry confirmed a **366px reply field inside a 390px phone pane**, with no horizontal page overflow. The field remains 80px tall across the five captured sizes. Both themes' roster, Team and Views captures also measured document width equal to the viewport.

Selected local evidence:

- [Phone reply editor](../../.scratch/ui-audit/final-editor-light-390x844.png)
- [Short-window editor and footer](../../.scratch/ui-audit/final-editor-dark-640x360.png)
- [Readable dark-theme email and attachment fallback](../../.scratch/ui-audit/final-ticket-dark-desktop.png)
- [Phone roster](../../.scratch/ui-audit/final-roster-light-mobile.png)
- [Phone User Management](../../.scratch/ui-audit/final-team-dark-mobile.png)
- [Phone Views](../../.scratch/ui-audit/final-views-light-mobile.png)

Full screenshots, probe output and test logs are in the gitignored `.scratch/ui-audit/` directory.

## Mechanical checks and review

The Impeccable source detector returned **three warnings**, all verified in context: attendance grouping, a quoted-message border, and the explicitly specified Gmail Arial typography. These are documented product choices rather than failures to implement the refinement.

The Design Taste source check returned **two gradient failures** on the incumbent logo/brand treatment and 34 warnings across the sampled files. The user-approved direction preserves that identity. Existing panel/overlay shadows, operational ID monospace, and compact labels explain most warnings; this is not a claim that the mechanical source check is clean. Its final login browser check returned three warnings: a compact TUUO label, an optional Inter declaration rendering a system fallback, and an empty-space heuristic on the centered authentication form. The earlier primary-button contrast warning was absent after the change.

Independent design and technical reviews were completed before implementation. The final fresh code review reported **no Critical or Important findings**, with a reduced-motion follow-up that was addressed. An earlier review's account-role regression was corrected, and real Add New User submission verifies `CS_EXECUTIVE`. Other backend/session changes and pre-existing cross-date drag semantics were explicitly outside that review.

## Verification

| Check | Result |
| --- | --- |
| ESLint | Passed, no findings |
| Next.js type generation and TypeScript | Passed |
| Unit suite | 102 files, **587 passed** |
| Integration suite | 39 files, **277 passed, 3 skipped**; recorded before the final layout-only corrections |
| Affected browser suite | **42 passed**, including all **14** new refinement cases and existing sidebar, ticket, Views, roster and Messages journeys |
| Production build | Passed; Next.js 16.3.5 compiled and generated all 42 static pages |
| Independent final review | No Critical or Important findings; reduced-motion follow-up addressed |

The final browser run used Playwright's normal managed server and a fresh isolated PGlite database. Its report and `test-results/.last-run.json` both record success with no failed tests. The PowerShell wrapper returned a nonzero status after converting test-server stderr into `NativeCommandError`; the logged stderr included a PostgreSQL client deprecation and development aborted-stream messages. These development-server warnings are preserved in the log and are not represented as clean runtime logs. They did not fail a browser assertion. The production build returned exit code 0.

Intermediate failures from stale seeded fixtures, polling-test teardown and outdated assertions are retained in scratch evidence. Final results above are from the completed run, not inferred from earlier partial passes. The completion ledger records the implementation and verification decisions.

## Remaining recommendations

1. **P2 — Long threads:** ticket history still has no server payload window or render window. Profile realistic long conversations and design a paginated history contract before claiming production-scale performance. Suggested follow-up: `$impeccable optimize`.
2. **P2 — Remaining custom dialogs:** the five migrated form families and mobile navigation use the new primitive; unrelated photo, Messages, SOP and other custom overlays still merit focused keyboard/screen-reader review. Suggested follow-up: `$impeccable harden`.
3. **P2 — Client time zones:** some country/abbreviation combinations are selectable but not mapped. Align the selector and domain mapping in a separate data-validation change; no client records were rewritten here.
4. **P3 — Further polish:** consider clearer compact Views-rail disclosure, balancing the Admin desk when it has no personal work, the isolated `bg-surface-2` token drift, and whether Inter should be bundled or removed from the optional font stack. These are recommendations rather than invented measurements or a reason to rebrand.

Retain the strong parts: role-aware server authorization, Claim-first ticket access, persistent drafts and session tabs, visible shift/presence cues, explicit outbound-mail state, meaningful fallback/error copy, and real support terminology. Any further visual pass should finish with `$impeccable polish` and rendered checks.

## Documentation consulted

- [Current Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md)
- [Next.js accessibility and route announcements](https://nextjs.org/docs/architecture/accessibility)
- [React Effect cleanup and request races](https://react.dev/learn/synchronizing-with-effects)
- [Tailwind attribute-driven dark mode](https://tailwindcss.com/docs/dark-mode)

## Scope limits

No physical-device/virtual-keyboard, full screen-reader, production CPU/network trace, production-load, real mailbox, or exhaustive destructive-error testing was performed. Screenshots taken before hydration could inject caret styles and produce development hydration warnings; those capture-induced differences were investigated and excluded from product findings. Expected avatar 404s use the existing initials fallback. Production-scale performance and full WCAG certification remain unclaimed.
