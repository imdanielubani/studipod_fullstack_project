# Calendar

**Status:** implemented.

**Responsibility:** Settings › Connected accounts › Calendars: connecting a candidate's Google
Calendar or Outlook, and writing their StudiPod sessions into it. One-way: StudiPod adds,
updates and removes its own events and never reads the calendar.

## Connecting (OAuth 2.0, authorization code with PKCE)

| Step                                                                                                     | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/calendar/{google\|microsoft}/connect` (candidate token, trusted origin, strict rate limit) | Random state, PKCE verifier and browser binding (32 bytes each). Valkey keeps `calendar:oauth:<sha256(state)>` → candidate, provider, verifier, sha256(binding), where to return, for 10 minutes. The binding goes into the HttpOnly `studipod_calendar_oauth` cookie (SameSite=Lax, path `/api/v1/calendar`, 10 minutes). Returns the provider's authorize URL.                                                                                                                                                                                                          |
| Provider sign-in and consent                                                                             | Scopes: Google `openid email https://www.googleapis.com/auth/calendar.events` (offline, fresh consent); Microsoft `openid email offline_access Calendars.ReadWrite`. No `User.Read`. Microsoft is never a way to log in.                                                                                                                                                                                                                                                                                                                                                  |
| `GET /api/v1/calendar/{provider}/callback` (the registered redirect URI)                                 | Takes the state once (GETDEL), checks the provider and that the cookie's binding matches (another browser or a replay: `expired`), exchanges the code with the verifier, checks the calendar scope was granted (`permission`, and the grant is revoked), needs a refresh token, saves the connection, queues a backfill, clears the cookie and redirects to `<WEBAPP_URL>/settings/connected-accounts` (or `/calendar/sync`) with `?calendar=<provider>&status=connected` or `&status=error&reason=denied\|expired\|permission\|failed\|unavailable`. Never answers JSON. |
| `GET /api/v1/calendar/connections`                                                                       | Both providers: `available` (configured on this server), `status` (`not_connected`, `connected`, `broken`), the calendar account's email (from the ID token), `connectedAt`, `lastSyncedAt`, `problem`.                                                                                                                                                                                                                                                                                                                                                                   |
| `DELETE /api/v1/calendar/{provider}?removeEvents=true\|false`                                            | Removes the StudiPod events first when asked (default; best effort, up to 500, four at a time), revokes the grant at Google (Microsoft has no single-app revoke), deletes the tokens and the event map. Idempotent. Audited.                                                                                                                                                                                                                                                                                                                                              |

Tokens (`calendar_connections.access_token`, `refresh_token`) are AES-256-GCM encrypted under a
key derived with HKDF-SHA256 from `TWO_STEP_ENCRYPTION_KEY` (label `studipod calendar tokens`),
with `calendar:<userId>:<provider>` as additional data. They never leave the API and the worker:
not in responses, job payloads, logs or the browser.

## Sync (worker, the `calendar` queue)

- **Trigger:** `NotificationEvents.sessionChanged` is called after every session change (booked,
  accepted, new time accepted, declined, withdrawn, cancelled or left, no-show, admin
  cancellations and moderation) and queues `sync-session` with the session id.
- **Rule** (`calendar-event-content.ts`): a session is in a person's calendar while it is
  CONFIRMED and their seat is accepted and not left. Cancelled, declined, withdrawn, expired
  and deleted sessions, and seats that declined or left, are removed. Completed and no-show
  sessions stay as they were. A suggested new time changes nothing until it is accepted.
- **Event:** "StudiPod session with <partner's full name>" (two people) or "StudiPod: <title>"
  (groups, everyone named in the description), the start and end in UTC with the candidate's
  time zone from onboarding (Google), a link to `<WEBAPP_URL>/sessions/<id>`. Never the
  organiser's message or a cancellation note.
- **Idempotent:** `calendar_events` maps connection + session to the provider's event id and a
  hash of what was written; unchanged sessions aren't written again. Google event ids are
  chosen by StudiPod (`studipod<sha256 hex>`), so a retried create finds the first one (409 →
  update); Microsoft creates carry the same value as `transactionId`. An event deleted in the
  calendar is added again on the next change while the session is on.
- **Backfill:** on connect, up to 200 upcoming confirmed sessions.
- **Sweep:** hourly at :35, sessions deleted outright (with an account) or ended without
  taking place that still have events get a `sync-session`.
- **Errors:** access tokens are refreshed a minute before they expire, and once more on a 401.
  `invalid_grant`, or a 403 that isn't a rate limit, marks the connection BROKEN (problem
  `REVOKED`) and, only on that change, tells the candidate: in-app `calendar.sync-stopped`
  and the `candidate.calendar-sync-stopped` email (always on). A broken connection is skipped
  until reconnected. Rate limits, 5xx and timeouts throw: BullMQ retries 6 times, 30 seconds
  doubling. Other calendars of the same session are finished first.

## Configuration

`src/config/calendar.config.ts`, all optional (see docs/deployment/environment-variables.md
and docs/integrations/integrations.md for the Google Cloud and Microsoft Entra set-up).

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
