# Support

**Status:** built.

**Responsibility:** Support tickets candidates send from Help › Contact support in the webapp, and the conversation with the support team that follows. Handled from the admin dashboard (Sidebar › Support).

## Pieces

| File                         | Role                                                                                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `support-tickets.ts`         | Topics, priorities and statuses (API ⇄ database), reply targets, overdue, the 7-day reopen window, unread replies, agent names, screenshots. |
| `support-screenshots.ts`     | Reads a screenshot stored with a ticket or a candidate's reply (never in public storage).                                                    |
| `support-notices.service.ts` | `SupportNotices`: tells the candidate about a reply (in-app `support.reply` and the `candidate.support-reply` email). Never throws.          |
| `support.module.ts`          | Exports `SupportNotices`.                                                                                                                    |

Candidate routes live in `src/gateway/support` (`/v1/support/tickets…`); admin routes in `src/modules/admin/support` (`/v1/admin/support…`).

## Rules

- Statuses: `open` (waiting for support), `awaiting-candidate` (support replied), `resolved`, `closed`. A support reply sets `awaiting-candidate` (or `resolved` with "Reply and resolve"); a candidate reply sets `open`.
- First reply targets by priority: Urgent 1 h, High 4 h, Normal 8 h, Low 24 h. `waitingSince` is set while the ticket waits on support.
- A candidate can reply to a resolved or closed ticket for 7 days after it was resolved or closed; the reply reopens it. Later replies get `409 SUPPORT_TICKET_LOCKED`.
- Internal notes (`SupportTicketMessage.kind = NOTE`) are only ever read by admin routes. Candidates see agents by display name (else full name) only.
- Permissions: `tickets.view` (read), `tickets.reply` (reply, notes, status, priority, category; makes an administrator a support agent who can be assigned), `tickets.assign` (assign). Every admin change goes to the ticket history (`support_ticket_events`) and the audit log (`admin.support.*`).
- Agent capacity of 8 unresolved tickets is shown on Support agents, not enforced.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
