# TUUO CS Ops shift-boundary attendance, overtime, and auto sign-off

Date: 2026-09-02  
Status: Implemented

Related: [2026-08-17-attendance-clock-design.md](./2026-08-17-attendance-clock-design.md), [2026-08-17-overtime-design.md](./2026-08-17-overtime-design.md), [2026-08-21-assignment-availability-design.md](./2026-08-21-assignment-availability-design.md), [2026-09-01-executive-release-reason-design.md](./2026-09-01-executive-release-reason-design.md).

This spec is authoritative for executive Online vs Idle vs Absent vs Offline at shift edges, per-shift Present, shift-end Sign off / Start Overtime, overtime runs, and 30-minute auto Sign off. Where the attendance-clock spec says an unsigned-off clock-in keeps **Sign off** only (blocking the next day’s Present), this file wins.

## Goal

Online is only Present during the assigned shift, or overtime **for that shift**. Every new shift needs its own Present. After the shift, they choose Sign off or Start Overtime (confirmations on both). Admin-assigned overtime auto-starts. Thirty minutes after the shift (or after assigned overtime hours elapse) with no overtime running, the server signs them off, logs them out, and returns leftover tickets to the Queue.

## Presence

CS executives:

| Condition | Status |
|-----------|--------|
| No active login | **Offline** (no indicator; Admin floor already maps missing presence to Offline) |
| Logged in, before/after the assigned shift, no overtime running for that shift | **Idle** (blue) |
| Logged in, assigned shift running, Present not pressed | **Absent** |
| Logged in, assigned shift running, Present pressed, not signed off | **Online** (or Busy / On Break) |
| Assigned shift over, overtime running for **that** shift | **Online** (or Busy / On Break) |
| Signed off, still logged in | **Idle**, even if shift time remains |
| Approved leave on the running shift | hidden (unchanged) |

`clockedIn` is Present for the **currently running** shift’s `workDate`, not any leftover `AttendanceDay`. Auto-assign may include executives with a running overtime interval even though the rostered window has ended.

Admins stay session-Online.

## Clock

- Every assigned shift needs its own **Present**. Login earlier is Idle until Present.
- Manual **Sign off** still warns and blocks while they hold assigned tickets or a pending handover. That path does not dump tickets.
- After Sign off they cannot Present again for that same shift.
- Shift B does not inherit Shift A. If their next assigned shift starts, Shift A’s attendance and overtime are closed first; leftover tickets go to the Queue; they are Absent/Idle until Present on B.

## Shift-end header

Same placement as the Present notice.

**No Admin-assigned overtime for that shift:** one card, Sign off first, Start Overtime second. Each press opens a confirmation before any write. Sign off uses the existing handover block. Start Overtime confirms that extra time starts now and needs Admin approval.

**Admin-assigned overtime:** skip the choice card. Show **Your overtime has started**. Sign off stays on the identity chip.

**Assigned overtime hours elapsed, still not signed off:** Sign off notice only (no second Start Overtime).

## Overtime runs (one per shift)

- **Admin-assigned** (`ASSIGNED` / `APPROVED`): auto-starts at shift end (`startedAt`). Stops when `startedAt + extraMinutes` elapses (`endedAt`). Then Idle; the 30-minute auto Sign off clock starts. No second Start Overtime on that shift.
- **Self-started** (`AUTO` / `PENDING`): button after shift end. Minutes accrue until Sign off or the next assigned shift cuts it. `extraMinutes` is written when the run ends (0.5-hour steps, minimum 0.5h). Running self-start rows may store `0` until then. A running `AUTO` / `PENDING` row still keeps them Online. Only **Approved** (and pending-auto with hours) rows count as overtime hours on the roster. Review lists ended `PENDING` `AUTO` rows with `extraMinutes > 0`.
- A run never carries into the next assigned shift for that person.

## 30-minute auto Sign off

Wall clock, server-authoritative (`reconcileShiftBoundaries` on the worker tick, `clockIn`, `signOff`, `startOvertime`, and `getClockMenuState`). Presence reads do not reconcile (that import would cycle presence → assignment).

Due at:

- shift end + 30 minutes, if no overtime started, or
- assigned overtime end + 30 minutes

If overtime is still running, it does not fire.

When due:

- Stamp `signOffAt` (handover block does **not** apply)
- Close availability
- End any leftover overtime row
- Revoke all login sessions
- Release every assigned ticket to the Queue (`TicketRelease.cause = AUTO_SIGN_OFF`, reason `Automatically signed off after shift.`)
- Cancel pending handovers that reference those tickets
- Notify every active Admin (`TICKET_UPDATE`)

## Admin mentions

- Support Desk floor **Recent releases** includes auto Sign off rows (label **Auto sign-off**).
- Handover Admin workspace shows today’s auto-returned tickets (person, ticket number, time).

## Data

`OvertimeEntry.startedAt` / `endedAt` (nullable). `TicketRelease.cause` (`EXECUTIVE` default, `AUTO_SIGN_OFF`).

## Out of scope

Renaming Idle to Visitor. Client-side idle timers. Editing assigned overtime hours. Payroll.

`pnpm release:check` must pass.
