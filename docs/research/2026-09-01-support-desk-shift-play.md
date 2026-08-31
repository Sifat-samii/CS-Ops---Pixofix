# Support desk industry patterns (primary sources)

Date: 2026-09-01  
Product: TUUO CS Ops Shift Play redesign of `/workspace/support-desk`

This note answers: what a world-class **agent landing** is for, versus views, ticket detail, and supervisor boards. Claims are tied to the vendor that owns them. Features that contradict [CONTEXT.md](../CONTEXT.md) or the human-only email policy are marked **do-not-build**.

Related spec: [2026-09-01-support-desk-shift-play-design.md](../superpowers/specs/2026-09-01-support-desk-shift-play-design.md).

## Job in one line

The desk is the **queue + ownership + urgency** layer. Ticket detail is how the operator resolves this customer. Views slice the universe of tickets. Reports inspect the past. Mixing those jobs on the post-login page is how a Zendesk-clone dashboard becomes unused clutter.

Zendesk Agent Workspace exists so agents “don’t have to switch between dashboards” and have “a full, customer-centric view of their work” ([About the Zendesk Agent Workspace](https://support.zendesk.com/hc/en-us/articles/4408821259930-About-the-Zendesk-Agent-Workspace)). Agent Home is “a personal command center” for assigned work, CCs/followers, and SLA-ordered next tickets ([Using Agent Home](https://support.zendesk.com/hc/en-us/articles/5064623131418-Using-Agent-Home-to-manage-your-work-efficiently)). Help Scout’s shared inbox exists because a shared Gmail mailbox cannot show who is working which email ([What Is A Shared Inbox?](https://docs.helpscout.com/article/1581-what-is-shared-inbox)). Front assignment exists so “every message [has] a clear owner” ([How to assign a conversation](https://help.front.com/en/articles/2344)).

## Landing vs views vs ticket vs supervisor

**Landing / Home / Inbox** answers “what is mine, and what is next.” Zendesk Agent Home is assignment-centric; unassigned queue work is not Home’s job — it lives in Views or omnichannel push ([Agent Home Solutions Guide](https://support.zendesk.com/hc/en-us/articles/6438860911258-Agent-Home-Solutions-Guide-to-optimize-ticket-workflow); [legacy dashboard recipe](https://support.zendesk.com/hc/en-us/articles/6357995390106-Support-recipe-Creating-a-view-to-replicate-the-legacy-agent-dashboard)). Help Scout default folders are Unassigned / Mine / Assigned / Closed ([Default Folder Views](https://docs.helpscout.com/article/1429-about-default-folder-views-in-help-scout)). Freshdesk’s default agent shortcut is New and My Open tickets ([Ticket List View](https://support.freshdesk.com/support/solutions/articles/37559-understand-the-ticket-list-view)).

**Views** organize the universe so people know the order of work. Zendesk: views “help you determine what tickets need attention from you or your team”; if you want trends, “it’s better to create a report” ([Creating views](https://support.zendesk.com/hc/en-us/articles/4408888828570-Creating-views-to-build-customized-lists-of-tickets)). Gorgias: views “guide your workflow … starting with one View before moving on to others” ([Views best practices](https://docs.gorgias.com/en-US/best-practices-and-templates-for-views-158197)). Intercom: views do not reassign ([Inbox custom views](https://www.intercom.com/help/en/articles/6588834-organize-your-inbox-with-custom-views-and-folders)).

**Ticket detail** is conversation + composer + context. TUUO already shipped this. The landing should open that workspace, not copy it.

**Supervisor board** is a different product. Intercom’s real-time dashboard is for Support Managers (Inbox health, capacity, SLA miss) and is a separate route from Inbox ([Real-time Dashboard](https://www.intercom.com/help/en/articles/5784131-real-time-dashboard)). Salesforce Omni Supervisor watches backlog and routing ([Omni-Channel Supervisor backlog](https://help.salesforce.com/s/articleView?id=service.omnichannel_supervisor_backlog_tab.htm&language=en_US&type=5)). Intercom even separates table layout as “great for support or shift managers” ([The Inbox explained](https://www.intercom.com/help/en/articles/6258745-the-inbox-explained)).

## Next-work mechanisms

- **Sorted views as a playbook.** Zendesk Play serves the next ticket in view sort that no other agent is viewing; views refresh every five minutes ([Play mode](https://support.zendesk.com/hc/en-us/articles/9186492658714-Using-Play-mode-to-quickly-work-through-tickets)).
- **Recommended sort.** Agent Home Recommended = live messaging first, then next SLA ([Using Agent Home](https://support.zendesk.com/hc/en-us/articles/5064623131418-Using-Agent-Home-to-manage-your-work-efficiently)). **Do not copy messaging-first on an email-only desk** — SLA-breached mail would lose to a live channel.
- **Push vs pull.** Salesforce offers work in the Omni widget for Accept ([Trailhead: route a case](https://trailhead.salesforce.com/content/learn/modules/omni-channel-lex/start-routing-omnichannel)). Front names hungry-hippos (anyone grabs), team-lead triage, and load balance ([Front workflows](https://help.front.com/en/articles/2206)). Zendesk omnichannel exists in part to prevent cherry-picking ([About omnichannel routing](https://support.zendesk.com/hc/en-us/articles/4409149119514-About-omnichannel-routing)).
- **Honest refresh.** Zendesk Agent Home: messaging is live; **email/web updates only on navigate/refresh** ([Agent Home limitations](https://support.zendesk.com/hc/en-us/articles/5064623131418-Using-Agent-Home-to-manage-your-work-efficiently)). Do not fake Intercom “no spinners” on a polled email desk.

## Collision, bulk, human-only email

Collision is awareness plus a hard stop on send/save in the better desks: Zendesk 409 on concurrent save ([Ticket not saved](https://support.zendesk.com/hc/en-us/articles/4408881786522-Ticket-not-saved-A-change-was-made-to-this-ticket-as-your-update-was-being-saved)); Help Scout pauses the send ([Collision detection](https://docs.helpscout.com/article/99-prevent-duplicate-replies-with-collision-detection)). TUUO already disables reply when `replyBlocked` on ticket detail. List-row eye icons and Play skip-if-viewing are optional; they are out of the Shift Play spec.

World-class bulk is per-ticket, best-effort, with a failure list ([Zendesk bulk](https://support.zendesk.com/hc/en-us/articles/4408886890906-Managing-tickets-in-bulk)). That stays on Ticket Views. Intercom Select-all-matching silent skips are the anti-pattern ([Get started with Inbox](https://www.intercom.com/help/en/articles/6274899-get-started-with-intercom-inbox)).

**Do-not-build on this landing:** Zendesk Agent Home Auto assist work list, AI auto-ack, omnichannel chat/voice chrome ([Using Agent Home](https://support.zendesk.com/hc/en-us/articles/5064623131418-Using-Agent-Home-to-manage-your-work-efficiently); [human-only client email policy](../superpowers/specs/2026-08-23-human-only-client-email-policy.md)).

## Photo-editing / shift CS — vendor gaps

- **File/share links as the job.** Vendors treat attachments as composer payloads. TUUO already classifies share/delivery mail as Work. Noise must not compete with SLA on the landing (Zendesk suspended tickets sit at the bottom of the views list so they don’t pollute the working set — [Creating views](https://support.zendesk.com/hc/en-us/articles/4408888828570-Creating-views-to-build-customized-lists-of-tickets)).
- **Client timezone on the row.** Intercom can show customer-timezone timestamps per conversation ([The Inbox explained](https://www.intercom.com/help/en/articles/6258745-the-inbox-explained)) but Inbox views cannot filter by company attributes ([Inbox custom views](https://www.intercom.com/help/en/articles/6588834-organize-your-inbox-with-custom-views-and-folders)). TUUO has IANA on the Client record — use Open/Sleeping on the Recommended card.
- **Named shifts and handover batches.** No vendor models a roster window as the unit of routing. Closest primitives: unassign-on-offline, last-responding-agent, Omni Accept/Decline. TUUO shift handover is ahead of generic helpdesks; keep it as a blocker on the landing (SOP-CS-04).
- **Two workstreams.** Freshdesk Workspaces isolate agents, SLA, and automations per workspace ([Workspaces](https://support.freshdesk.com/support/solutions/articles/50000011863-workspaces-to-optimize-support-operations)). Keep `CLIENT_SUPPORT` pinned; do not put a Portal facet on this page.

## Anti-patterns used in the Shift Play spec

1. Using the landing as a report (volume charts, chips that don’t filter) — Zendesk replaced that with Agent Home ([legacy dashboard recipe](https://support.zendesk.com/hc/en-us/articles/6357995390106-Support-recipe-Creating-a-view-to-replicate-the-legacy-agent-dashboard)).
2. Home that is Mine-only while culture is Claim-from-queue, or an unfiltered All-open dump. Help Scout Unassigned appears when needed; Agent Home hid the queue and Zendesk had to publish a recipe to get it back.
3. Stale lists that look live (fake Live pulse).
4. Omnichannel chrome on an email desk (messaging-first Recommended).
5. Same metric on landing, Views, and reports meaning three different things.

## Implications locked into the spec

- Executive landing = Agent Home + Help Scout Unassigned, with TUUO shift blockers first.
- Admin floor = Intercom/Salesforce supervisor strip, plus personal Play only if the Admin holds live tickets.
- Rank by whichever clock is sooner (SLA or client due), never newest, never live-chat first.
- Claim Unassigned only when My Tickets has no live New/Open.
- Poll every 10s and show last refreshed.
- Collision stays on ticket detail. Bulk stays on Views. Composer stays on ticket detail.
