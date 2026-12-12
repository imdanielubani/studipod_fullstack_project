# Moderation

**Status:** in use by webapp Messages and Find partners (reports), webapp account standing
(`src/gateway/moderation/`, tag "Moderation") and admin Moderation
(`src/modules/admin/moderation/`, tag "Admin moderation").

**Responsibility:** Reports grouped into cases, decisions and what they do, appeals, the
messaging restriction, and the moderation emails.

## What lives here

| File                          | What it does                                                                                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moderation.constants.ts`     | Wire enums, severity due hours, limits, error codes (`moderation.*`), audit actions (`admin.moderation.*`), `RPT-` and `APL-` numbers.                               |
| `moderation-rules.ts`         | Pure rules: severity of a reason, due time, a report joining a case, overdue, queue order, which decisions need a code, appeal window.                               |
| `moderation-cases.service.ts` | Files candidate and admin reports into cases (inside the caller's transaction) and finds a running messaging restriction.                                            |
| `moderation-emails.ts`        | Decision notices (with the one-time appeal link for suspended or blocked people), report reviewed, appeal answered, and the private-messages alert for Super Admins. |
| `appeal-tokens.ts`            | Issues one-time appeal tokens; only a keyed digest is stored.                                                                                                        |

## Cases

- A report joins the case about the same person and kind (`messages` when it points at
  messages, else `user`) while that case is submitted, under review or escalated. A decided or
  closed case never takes new reports: a new case opens.
- Severity: harassment high; offensive, fake and other medium; spam and no-show low. Due 4, 24
  or 48 hours after the report. A more serious report raises the severity and the reason, and
  the due time only moves earlier.
- Status: `submitted` → `underReview` (assigned) → `escalated` (Super Admin decides or sends back)
  → `decided` → `closed`. Dismiss closes at once. Closing emails everyone who reported it.
- Reporters are never shown to administrators (only how many) and never to the person reported.
- Admins can open a report from Moderation › Blocks: a `user_reports` row with source `admin`,
  `opened_by_id` set and no reporter.
- The migration `20261212200000_messages_moderation` grouped every open Find partners report
  into a case per reported person.

## Decisions

| Kind     | Effect                                                                         | Code         |
| -------- | ------------------------------------------------------------------------------ | ------------ |
| dismiss  | Closes the case; reports marked dismissed                                      | no           |
| warn     | A notice for the person                                                        | no           |
| restrict | No sending messages for 1, 3, 7, 14 or 30 days                                 | emailed code |
| suspend  | Account suspended, signed out everywhere, until reactivated in Users           | emailed code |
| block    | Account blocked, signed out everywhere, a waiting deactivation request dropped | emailed code |

The person sees the kind and the reason category, never the note or who decided. Appeals: one
per decision, within 14 days, answered by an administrator who didn't decide. "Change" lifts
the effect (a suspension or block only if the account status still comes from that decision).
Suspended and blocked people get a 14-day one-time appeal link (`{WEBAPP_URL}/appeal?token=…`).

## Private messages

Reading the reported messages of a case needs `moderation.messages`, a reason and an emailed
code. Access lasts 30 minutes, covers only that case's reported messages, is audited, and every
other active Super Admin is emailed.
