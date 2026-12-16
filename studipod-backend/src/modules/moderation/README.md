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
| `moderation-block-alerts.ts`  | Files a candidate's new block as a block signal on a case, raises the case for repeated blocks, and marks signals unblocked.                                         |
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
  The same goes for people who blocked (see Blocks).
- Admins can open a report from Moderation › Blocks: a `user_reports` row with source `admin`,
  `opened_by_id` set and no reporter.
- The migration `20261212200000_messages_moderation` grouped every open Find partners report
  into a case per reported person.

## Blocks

Blocking someone alerts Moderation. We reuse cases rather than a parallel inbox, so a block is
reviewed with any reports about the same person; each block is kept as a row in
`moderation_block_signals` (`user_blocks` rows are deleted on unblock, signals are not).

- **Every place a candidate blocks** goes through `blockIn` (`src/gateway/partners`): Block in
  Find partners, Discover, a profile, Requests and Messages (`POST /partners/blocks`), Delete
  and block on a message request, and Also block on a report from Find partners, Messages or a
  study group's chat. Study groups and session feedback have no block of their own. Blocking
  someone already blocked changes nothing.
- **A block alone** joins the person's open user case (a `blockAdded` timeline entry; nothing
  else changes but, at most, an earlier due time) or opens one with the reason `blocked`: low,
  due 72 hours after the block, so after low reports. The first report on it gives the case
  the report's reason.
- **Report + Also block** files the block on the report's case with `withReport`. The report is
  the alert: no `blockAdded` entry, no second change.
- **Repeated blocks:** 3 different people within 30 days (`MODERATION_RULES.repeatedBlockPeople`
  and `repeatedBlockDays`; constants, as Moderation has no admin-tunable thresholds) raise the
  case once: high, due within 4 hours at the latest, `repeated_blocks_at` set and a
  `repeatedBlocks` timeline entry by the system. Only blocks not yet reviewed count (on no case
  or on a case still submitted, under review or escalated), so a decided case resets the count.
- **Alerting admins** is what urgent reports get: the case goes to the top of the queue and
  the `/admin` socket's `moderation:summary` refreshes everyone's Moderation badge and queue.
  There is no moderation email to admins for reports, so there is none for blocks either.
- **Privacy:** the blocked person is never told. Admins see where (source and context:
  `conversation`, `messageRequest` or `groupChat`), when, whether it came with a report and
  when it was unblocked, and how many different people blocked, never who (as with
  reporters). Blockers get no "report reviewed" email or report update for a block.
- **Unblocking** sets `unblocked_at`; the entry stays on the case.
- **Admin or system blocks** don't alert (`by` other than `candidate`); none exist today.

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
