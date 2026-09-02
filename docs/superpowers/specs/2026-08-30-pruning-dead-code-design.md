# Pruning Dead Code — Skill Design

Date: 2026-08-30
Status: Approved

Related: `.agents/skills/pruning-dead-code/SKILL.md` (the skill this spec describes), `.agents/skills/code-review/SKILL.md` (review, not delete), `.agents/skills/improve-codebase-architecture/SKILL.md` (deepening, not hygiene).

## Name

**`pruning-dead-code`**

Prune means cut dead wood and leave living branches. The name is the job (remove unused/duplicate leftover) plus the guardrail (never cut what still lives). It is not a persona and not a whole-repo rewrite.

## Goal

When the user asks to clean up after a feature or bugfix, the agent inventories leftover code in that change set, proves each candidate is dead or keeps it, reports evidence, and waits. Only approved Dead items are removed. The codebase stays professionally maintained without silent deletion of essential code.

## Non-goals

- Auto-running at the end of every feature
- Whole-repo unused-code hunts
- Architecture deepening, renaming for taste, rewriting working logic, format-only churn
- Deleting “ugly but required” code
- A “god-level developer” roleplay wrapper

## Trigger

Model-invoked. Loads when the user asks to clean up, tidy, prune, remove unused / dead / duplicate / irrelevant / leftover code, or strip leftovers after a feature or bugfix.

Does not load merely because a feature just shipped.

## Scope

Inspect only the pinned change set (git diff vs a fixed point, or the files from that feature) **plus their callers**. If the user did not name a fixed point, ask. Empty diff → stop.

## Iron law

Nothing is deleted, inlined, or tidied away until:

1. It fails a **prove-alive** check with cited evidence, and
2. The user approves that item.

Doubt = keep. Uncertain (dynamic, string, reflection, docs-only references) = keep, list separately, do not propose delete.

## Process

1. Pin the change set.
2. Inventory candidates in that set and callers: unused imports/exports, dead functions/components, commented-out blocks, leftover debug, unused CSS/types, leftover test helpers, docs that describe removed behavior, and duplicate logic.
3. Prove-alive each candidate (callers, tests, string/dynamic refs, routes, Prisma, env, `AGENTS.md` / specs). Classify **Dead** / **Keep** / **Uncertain**. Duplicate logic is **Dead** only when one copy has no remaining callers after the other stays; merging two live copies is a refactor, not a prune — list it Uncertain, do not merge unasked.
4. Report, then wait. No edits yet.
5. Apply only approved Dead items. Re-run lint/typecheck/tests for the touched area. Re-prove nothing essential vanished.

## Never-delete (unless the user explicitly overrides)

Auth, guards, `proxy.ts`, RLS-adjacent code; Prisma schema / migrations / leftover identifiers called out in `AGENTS.md`; known-gap adapters (fake Gmail, in-memory queues, fallbacks); public routes, webhooks, health fields; anything referenced from tests, specs, or seed scripts; speculative “might be unused later.”

## Report

```
## Dead (needs your yes)
| Item | File | Evidence it is unused | Proposed action |
## Uncertain (left alone)
| Item | Why it was not proposed |
## Keep (had a live reference)
(short; only if something looked unused but wasn’t)
```

Then: approve all Dead, pick IDs, or cancel.

## Success

- The agent never edits before the user answers the report.
- Every proposed deletion cites a failed prove-alive check.
- Essential and uncertain code is left alone.
- After apply, the touched area still typechecks, lints, and tests.
