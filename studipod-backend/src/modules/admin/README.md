# Administration

**Status:** accounts, roles, permissions and the audit log exist, with Admin users, Roles & permissions and the Audit log pages (endpoints below).

**Responsibility:** everything the Admin Dashboard needs that candidates must never reach. All routes are served under `/api/v1/admin/*` and require an administrator token plus a permission check (`AdminAuthGuard` + `PermissionsGuard` from the authentication module).

| Submodule         | Responsibility                                                                         |
| ----------------- | -------------------------------------------------------------------------------------- |
| `administrators/` | Administrator accounts (separate from candidate accounts) with resolved access         |
| `roles/`          | Named roles that group permissions (`super-admin` is maintained automatically)         |
| `permissions/`    | Permission catalogue (`<area>.<action>`, matching the dashboard) and its start-up sync |
| `audit-logs/`     | Append-only record of privileged and security-relevant actions, and its console page   |
| `team/`           | Admin users and Roles & permissions: module, emailed codes, guard rails                |
| `users/`          | Users › All users: candidate list, profiles, deactivation queue and account actions    |
| `moderation/`     | Moderation: Queue, Case, Private messages, Blocks, History and appeals (see below)     |
| `feed/`           | Feed: posts, reels, comments, photos, posting access and Activity (see below)          |

## Admin users and Roles & permissions (`administrators/`, `roles/`, `team/`)

- Reading needs `admins.view`; every change needs `admins.manage` (sensitive, Super Admin by
  default). Permissions are read from the database on every request, so a change applies from
  the administrator's next request.
- `GET /admin/administrators` (search, status `active|invited|suspended|no_role`, role, pages
  of 20) and `/{id}` (roles, permissions, sessions, latest activity and `can`). Removed
  administrators are left out.
- Invite (`POST /admin/administrators/invitations`: name, work email on `ADMIN_EMAIL_DOMAIN`,
  role), change role, suspend, reactivate and remove each email the administrator a 6-digit
  code; `POST /admin/team/challenges/{id}/confirm` makes the change after every check runs
  again (same code rules as Users). Resending (`/invitation/resend`) and withdrawing
  (`/invitation/revoke`, deletes the invited account) need no code.
- The invitation email (`staff.account-setup`) links to `/accept-invite?token=…` (72 hours,
  single use, newest link only). The public `POST /admin/auth/invitations/validate` and
  `/accept` show who it is for and set the first password (reset-password rules).
- Suspending signs them out everywhere and they can't sign in; removing also takes their roles
  away and hides them (inviting the same address again brings the row back). Their pending
  team codes stop working.
- Roles: `GET /admin/roles`, `/catalogue` (grouped by sidebar module) and `/{id}`; `POST
/admin/roles` creates one (no code: nobody has it yet); `PATCH /admin/roles/{id}` and `POST
/{id}/delete` (with `reassignToRoleId` when someone has it) need a code. Super Admin is
  built in (`roles.is_system`) and read-only.
- Guard rails: nobody changes their own access or edits a role they hold; only a Super Admin
  gives or changes Super Admin; nobody gives a role or adds permissions they don't hold; there
  is always an active Super Admin (checked under an advisory lock).
- Every change writes an `admin.team.*` audit entry (`targetAdministratorId`, `name`,
  `roleId`, `roleName`, `reason`).

## Audit log (`audit-logs/`)

- `GET /admin/audit-logs`, `/filters`, `/{id}` and `/export` need `audit.view`. Filters:
  administrator, area (from the event name), outcome, days (UTC), target (`targetType` +
  `targetId`, read from the metadata) and `q` (email entered, event name, administrator).
- Rows carry a plain-words summary (`audit-log-views.ts`, reusing the dashboard's Activity
  lines) and a console link to what the event was about. The detail hides any code, token,
  password or other secret in the metadata.
- The CSV export streams at most 10,000 rows (`X-Total-Rows`, `X-Truncated`) and is itself
  audited (`admin.audit.exported`).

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

## Feed (`feed/`)

- Tables: `feed_posts` (posts and reels), `feed_photos`, `feed_comments`, `feed_reports`,
  `feed_decisions`, `feed_posting_pauses`, `feed_activity` and `feed_challenges`. Candidates'
  feed endpoints are not built yet; these are the admin side.
- Every `GET /admin/feed/*` needs `feed.view`: `summary` (the sidebar count), `filters`,
  `content?kind=post|reel`, `comments`, `photos`, `posting-access`, `activity`, and one item
  at `content/{id}`, `comments/{id}` and `photos/{id}`. Lists take `tab`, their filters, `q`,
  `page` and `pageSize` (8 by default, 50 at most) and return the page, the count of every tab,
  the area total and the header numbers. People who reported something are never named.
- Hide, unhide, remove, restore, turn comments off or on, dismiss reports, ask for a photo
  description and decide need `feed.act` (sensitive). Pausing posting, moving its end date and
  restoring it early need `feed.posting_access` (sensitive).
- Posts and reels go live as soon as they are shared: nothing waits for an administrator.
  Moderation only reacts: reports, hiding, removing, restoring and pausing posting.
- Removing a post, reel or comment, deciding on a report, pausing posting and moving a pause's
  end email the administrator a 6-digit code (`POST /admin/feed/challenges/{id}/confirm`), with
  the same rules as the Users actions. The permission is checked again when the code is
  confirmed.
- Reported items are due 4 hours after the first report. "Remove and pause" pauses the author
  for 7 days; pauses last 3, 7, 14 or 30 days and can be moved up to a year ahead. A pause that
  runs out is written to Activity as "Pause ended".
- Every change writes an `admin.feed.*` audit entry and a line in Activity (kept 12 months),
  and tells the candidate in the app (and by email for removals and pauses), using the
  `feed.*` notifications.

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
