# Administration

**Status:** accounts, roles, permissions and the audit log exist (used by administrator authentication). Administrator management screens and endpoints are not built yet.

**Responsibility:** everything the Admin Dashboard needs that candidates must never reach. All routes are served under `/api/v1/admin/*` and require an administrator token plus a permission check (`AdminAuthGuard` + `PermissionsGuard` from the authentication module).

| Submodule         | Responsibility                                                                         |
| ----------------- | -------------------------------------------------------------------------------------- |
| `administrators/` | Administrator accounts (separate from candidate accounts) with resolved access         |
| `roles/`          | Named roles that group permissions (`super-admin` is maintained automatically)         |
| `permissions/`    | Permission catalogue (`<area>.<action>`, matching the dashboard) and its start-up sync |
| `audit-logs/`     | Append-only record of privileged and security-relevant actions                         |
| `users/`          | Users › All users: candidate list, profiles, deactivation queue and account actions    |
| `moderation/`     | Moderation: Queue, Case, Private messages, Blocks, History and appeals (see below)     |

## Users (`users/`)

- `GET /admin/users`, `/admin/users/filters`, `/admin/users/deactivation-requests` and
  `/admin/users/{id}` need `users.view`. Contact details are masked (`c•••@g•••.com`).
- The profile's `about` block also has the candidate's own Settings › Profile and Location
  answers, read only: `region`, `aboutYou` (plain text, shown as text), `sessionMinutes` and
  `partnerLevel` (`similar` or `any`); null when not given (`users/admin-user-about.ts`).
- Reactivate, block, unblock, show contact details and approve a deactivation need
  `users.manage`: `POST /admin/users/{id}/actions` (reason, plus a category when blocking)
  emails the administrator a 6-digit code (10 minutes, resend after 45 seconds, 5 tries);
  `POST /admin/users/actions/{challengeId}/confirm` makes the change. After the last wrong
  code the administrator is signed out and locked for 15 minutes.
- Blocking signs the candidate out everywhere; the row is kept so the email can't sign up
  again. Suspension is automatic (Moderation) and only reactivated here.
- Approving a deactivation needs every support ticket closed. The account closes at once and
  is erased 30 days later (`users/account-erasure.service.ts`, hourly); logging in before then
  reopens it. Declining emails the candidate the administrator's message.
- Plan is Free for everyone until billing exists.

See [authentication-architecture.md](../../../docs/security/authentication-architecture.md) and [security-standards.md](../../../docs/security/security-standards.md#audit-logging).

## Feed permissions

- `feed.view`, `feed.act` (sensitive), `feed.review` and `feed.posting_access` (sensitive) are
  in the catalogue so the Feed section of the dashboard can be granted. There are no Feed
  endpoints yet; the dashboard's Feed pages run on sample data until they are connected.

## Moderation (`moderation/`)

- Every `GET /admin/moderation/*` needs `moderation.view`. Assign, escalate, decide, close,
  answer appeals and open a report from Blocks need `moderation.manage` (sensitive). Reading
  reported private messages needs `moderation.messages` (sensitive). `GET
/admin/users/{id}/moderation` needs `users.view` and `moderation.view`.
- Restrict, suspend and block, and opening private messages, email the administrator a
  6-digit code (`POST /admin/moderation/challenges/{id}/confirm`), with the same rules as the
  Users actions.
- Escalated reports can only be decided or sent back by a Super Admin. An appeal must be
  answered by someone other than the administrator who decided.
- Every change writes an `admin.moderation.*` audit entry. Rules and emails: see
  `src/modules/moderation/README.md`.
