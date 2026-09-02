# TUUO CS Ops Clients Module Design

Date: 2026-08-17  
Last updated: 2026-09-02  
Status: Implemented

This spec is the contract for the Clients directory. Related: [2026-08-16-team-module-design.md](./2026-08-16-team-module-design.md), [2026-08-21-support-desk-workspace-design.md](./2026-08-21-support-desk-workspace-design.md).

## Implementation status (2026-08-22)

Shipped: Prisma `Client` + `ClientContact`, CSV seed `pnpm db:import-clients` (insert by `internalName`, skip existing), `/clients` directory with search and completeness / country / House filters, `/clients/[clientId]` account card, Admin `/clients/new` and edit, both-role browse with Admin-only mutations. Later Support Desk ingest sets optional `Ticket.clientId` when `customerEmail` matches a `ClientContact` POC or CC email; tickets remain valid unmatched. INTERNAL staff CCs may repeat across accounts and do not attach inbound mail. Ticket detail shows the Client internal name when matched. Header **Time zones** (`listClientTimeZones`, `app/components/client-time-zones.tsx`) groups accounts by IANA (`ianaTimeZone` + country) with live local and Bangladesh (`Asia/Dhaka`) clocks; weekday 09:00–17:00 local is **Open**, else **Sleeping**; unmapped accounts sit in **Timezone not set**.

Not in this slice: delete/archive, photos, public REST API.

## Goal

Replace the `/clients` coming-later shell with a lookup directory of TUUO support accounts so CS can find who to email, and an Admin can keep the list current after the CSV import.

## Roles and access

- Both `ADMIN` and `CS_EXECUTIVE` may load `/clients` and `/clients/[clientId]`.
- `ADMIN` only: `/clients/new` and all add/edit actions (`requireRole(["ADMIN"])`).
- CS Executive hitting `/clients/new` is redirected to `/workspace/support-desk?notice=forbidden`. Hiding **Add client** / **Edit client** is not authorization.
- Executives get a **Clients** item in Workspace navigation. Admin keeps **Clients** in Operations.

## Routes

| Path | Screen |
|------|--------|
| `/clients` | Directory |
| `/clients/new` | Admin create |
| `/clients/[clientId]` | Account card (`clientId` is the cuid) |

`proxy.ts` matcher includes `/clients` and `/clients/:path*`. `requiredRolesForPath` treats `/clients/new` as Admin-only and other `/clients` paths as both roles.

## Data model

A **Client** is a support account, not the ticket customer.

```
enum ClientContactKind { POC, CC, INTERNAL }

model Client {
  id           String   @id @default(cuid())
  internalName String   @unique
  companyName  String?
  country      String?
  timeZone     String?
  notes        String?
  houseAccount Boolean  @default(false)
  contacts     ClientContact[]
}

model ClientContact {
  id        String            @id
  clientId  String
  name      String?
  email     String?
  kind      ClientContactKind
  sortOrder Int
}
```

- `internalName` is required, unique, max 128. Case-insensitive duplicate check in the service.
- Completeness: complete when any contact has an email. Name-only stubs stay in the directory.
- House Account is a boolean. CSV notes matching “House Account” set the flag.
- “Include name@pixofix.com” (and a notes field that is only an email) become `INTERNAL` contacts.
- POC and CC emails are unique case-insensitively across clients (`ClientContact_email_lower_key`, SQL `lower(email) WHERE email IS NOT NULL AND kind IN ('POC', 'CC')`). App create/update enforces the same POC/CC rule (`assertContactEmailsAvailable`). INTERNAL staff addresses may repeat on many accounts and do not attach inbound mail.
- No delete in this slice. Re-import does not overwrite Admin edits.

## Import

`data/seed/client-contacts.csv` keeps the operational header (`Company Names` … `Column 1`, `Column 2`). `pnpm db:import-clients` parses quoted multiline CC lists, normalizes country/timezone, and inserts missing `internalName` rows only.

## Screen contracts

Directory: search (name, company, country, notes, contact name/email); pills for All / Incomplete / Complete / House; country filter; table of internal name, company, country, timezone, POC, completeness. Empty, loading, and error states required. Admin **Add client**.

Account card: initials, company, completeness and House pills, country, timezone with local time when an IANA mapping exists, grouped contacts (POC / CC / Internal CC) with mailto, notes. Admin **Edit client**. Missing id shows **Client unavailable**.

Create/edit: internal name required; optional company, country, timezone, House, notes; contact rows (kind, name, email). Loading/disabled submit feedback.

## Testing

- Unit: country/timezone/notes/address parsing, CSV sample + seed file, authorization matrix and executive Clients nav.
- Integration: create/list/filter, duplicate internal name, duplicate POC/CC email, INTERNAL staff email on many clients, import skip-existing, contact replace on update.
- E2E: Admin browse/filter/open/create; Executive browse without add/edit and forbidden `/clients/new`.
