# Webapp gateway

Everything the candidate webapp (`studipod-webapp`, the PWA) calls on the backend lives in
this folder. Admin dashboard routes stay under `src/modules/authentication/admin` and
`/api/v1/admin`; the webapp never calls them, and these routes never accept admin tokens.

Webapp routes are `/api/v1/<route>`; admin routes are `/api/v1/admin/<route>`. Same API
server, but separate routes, cookies, token secrets and tables.

| Folder            | Routes (`POST /api/v1/auth/…`)                                                                                                                                              | Used by                       |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `candidate-auth/` | `sign-up`, `log-in`, `oauth/google`, `oauth/firebase`, `refresh`, `log-out`, `email/verify`, `email/resend`, `password/forgot`, `password/reset/validate`, `password/reset` | Splash screen, authentication |

Onboarding (`onboarding/`): `GET /api/v1/onboarding`, `PUT /api/v1/onboarding/steps/{step}`,
`POST …/steps/{step}/skip`, `POST …/restart`, `POST …/finish`, `PUT …/photo` (candidate
access token), and the catalogue under `/api/v1/catalogue` (public lists; requests for
missing professions and exams need the token). Answers are checked against the catalogue
and stored in `candidate_onboarding.answers`; Finish sets `users.onboarding_completed_at`.
The catalogue lives in code (`onboarding/catalogue/catalogue.data.ts`, same IDs as the
webapp) until the admin catalogue screens exist.

Messages (`messages/`): `/api/v1/messages/conversations` (list, open with a partner or as a
message request, accept or delete a request, one conversation, its messages, send text or a
file (with replies), read, mute, archive or mark unread, edit, delete for me and its undo,
delete for everyone, reactions), `GET /api/v1/messages/unread` for the badge, `GET /api/v1/messages/search`,
`GET`/`PATCH /api/v1/messages/presence` (show online status, who can message you) and `POST /api/v1/messages/reports`. Rules:
`src/modules/messaging/README.md`.

Home (`home/`): `GET /api/v1/home` (candidate access token, read only) gives the figures
only the webapp Home needs, from three reads in parallel:

```json
{
  "week": {
    "startsAt": "2026-12-07T00:00:00.000Z",
    "endsAt": "2026-12-14T00:00:00.000Z",
    "timeZone": "Europe/London"
  },
  "sessionsThisWeek": 3,
  "practiceMinutesThisWeek": 90,
  "profile": { "completion": 90, "missing": ["photo"] }
}
```

The week runs Monday 00:00 to Monday 00:00 in the time zone from onboarding (UTC without
one). `sessionsThisWeek` counts confirmed and completed sessions starting that week where
the candidate's seat is accepted and not left; `practiceMinutesThisWeek` adds the minutes of
those that have ended, except one the candidate was marked as not joining (unless reversed).
`profile.completion` is the onboarding figure; `missing` lists unanswered or skipped steps
in step order, then `photo`. Everything else on Home comes from the routes that own it
(Sessions, Find partners, Groups, Messages unread, My exams).

Account standing (`moderation/`): `GET /api/v1/moderation/me`, `POST …/notices/{id}/seen`,
`POST …/appeals`, and the public `GET`/`POST …/appeals/by-token` for suspended or blocked
people using the link from their email. Since they can't log in to reach Help, the decision
(`supportEmail`) and the link errors (`meta.supportEmail`) carry the support address
(`EMAIL_SUPPORT_ADDRESS`). Rules: `src/modules/moderation/README.md`.

Calendars (`calendar/`): `GET /api/v1/calendar/connections`, `POST
/api/v1/calendar/google/connect`, `DELETE /api/v1/calendar/{provider}` (candidate
access token; changes need a trusted origin) and `GET /api/v1/calendar/{provider}/callback`
(the OAuth redirect URI, answers with a redirect to the webapp). One-way sync of sessions into
Google Calendar: `src/modules/calendar/README.md`.

Account deactivation (`account-deactivation/`): `GET`, `POST` and `DELETE
/api/v1/account/deactivation-request` (candidate access token). Candidates can't delete their
own account: they ask, and an administrator answers within 30 days (Users › All users ›
Account deactivation). Approved accounts close at once and are erased 30 days later; logging
in before then reopens the account (`accountRestored: true` on the session). Blocked
accounts can't log in (`ACCOUNT_BLOCKED`, 403) and their email can't sign up again.

Account settings (`account/`): Settings › Personal information, Password & security and
Connected accounts (Swagger tag "Account settings"), and Download your data (tag "Download
your data"). Every route needs the candidate access token except opening the emailed link.

| Route                                                                       | What it does                                                                                                                                                                                    |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`, `PATCH /api/v1/account`                                              | Names (sign-up rules) and an optional mobile number (`users.mobile_number`, E.164; without +code it is read with the onboarding home country).                                                  |
| `POST /account/email-change`, `…/resend`, `DELETE …`                        | Needs the password. A single-use link (24 hours, HMAC digest in `user_email_changes`) to the new address, a notice to the old one. Resend once a minute, 5 times.                               |
| `POST /account/email-change/confirm`                                        | Public, strict rate limit. Changes the email (stays verified), voids reset links, logs out every other session (the caller's stays if it sends its token).                                      |
| `POST /account/password`                                                    | Current password (5-try pause), sign-up rules, not the same. Logs out the other sessions and emails "password changed".                                                                         |
| `GET /account/sessions`, `DELETE …/{id}`, `POST …/sign-out-others`          | Live sessions with the device read from the User-Agent and the approximate city. Never the IP address.                                                                                          |
| `GET /account/sign-in-methods`, `POST …/google`, `…/apple`, `DELETE …/{id}` | Connect with the same proofs as log in (one per provider; one used by another account is refused); the owner is emailed. Disconnect only while another way to log in remains.                   |
| `GET`, `POST /account/data-export`                                          | Once a day. The worker (`data-export` job, hourly `data-export-sweep`) builds one JSON file into the private bucket under a random key and emails a 7-day signed link.                          |
| `GET`, `PATCH /account/preferences`                                         | Language & region: language (en-GB), 12h or 24h, date format, week start. Defaults until saved; PATCH needs a trusted origin.                                                                   |
| `PUT /account/preferences/consent`                                          | Cookie choices (preferences, analytics; essential always on) from the banner, Settings or log in. Each save is added to the consent history and included in Download your data. Trusted origin. |

Decisions: accounts that only log in with Google or Apple can't change their email until they
set a password (`POST /auth/password/forgot` emails the link to the current address, proving
it is theirs); "Set a password" in Settings uses that same link. Provider log in matches the
provider's subject, not its email, so a changed StudiPod email never breaks Google or Apple
log in. Audit events (`candidate.account.*`) carry the user id only, never an address, number
or token.

## Conventions

- One sub-folder per webapp feature: controller, service, constants, errors, Swagger docs
  (`*.docs.ts`, `dto/*.responses.ts`).
- Every route is in the Swagger document under a "Candidate …" tag, updated in the same
  commit as the route.
- Candidate accounts are the `users` table; sessions are `user_sessions` with rotating
  `user_refresh_tokens`. They use their own secrets (`JWT_ACCESS_SECRET`,
  `JWT_REFRESH_SECRET`), audience (`studipod-webapp`) and cookie (`studipod_refresh`,
  path `/api/v1/auth`), so a candidate token can never reach admin routes.
- Cookie-authenticated routes use `TrustedOriginGuard`: the webapp origin must be in
  `CORS_ALLOWED_ORIGINS` and the request must carry `X-Request-Id`.

## Candidate authentication

| Rule              | Value                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------- |
| Password          | 8–128 characters, a letter, a number (0–9) and a special character (same as webapp)      |
| Wrong passwords   | 5, then logging in pauses for 15 minutes (`ACCOUNT_LOCKED`, 429)                         |
| Session           | 30 days from the last use; browser session only when "Keep me logged in" is off          |
| Verification code | 6 digits, valid 24 hours, a new one every 60 seconds; 5 wrong, then wait 10 minutes      |
| Reset link        | Single use, 1 hour, at most 3 emails an hour; resetting logs out every device by default |

- `sign-up`, `log-in`, `refresh` and `log-out` set or read the `studipod_refresh` cookie, so
  they need the webapp's Origin and `X-Request-Id` (`TrustedOriginGuard`).
- `email/verify` and `email/resend` need `Authorization: Bearer
<accessToken>` (`CandidateAuthGuard`): candidate audience, live session, active account.
- Emails (code, reset link, password changed, email verified, verification reminders) link to
  `WEBAPP_URL`.
- "Email verified" (`candidate.account-verified`) goes once, the first time the email becomes
  verified: after the code, or when Google or Apple creates the account or verifies an
  unverified one. Only the request whose conditional update set `email_verified_at` sends it.
  Its button opens `/onboarding` while set-up isn't finished, else `/home`. (Verifying through
  a password reset link sends the password changed email only.)
- Verification reminders (`candidate.verify-email-reminder`) are sent by the worker only
  (`VerificationRemindersService`, hourly job `verify-reminders`): about 24 hours and about 3
  days after an email and password sign-up that is still unverified, then none (nothing from
  4 days on). Each carries a new code issued like a resend; the claim on
  `users.verify_reminders` and the new code are one transaction, so overlapping runs send each
  reminder once. `CandidateVerificationModule` shares the code service with the worker.
- Google sign-in: the webapp opens Google's own pop-up and sends the one-time code to
  `oauth/google`. Apple sign-in: the webapp signs in with Firebase and sends the ID token to
  `oauth/firebase`. See `docs/integrations/integrations.md` for the rules and set-up.
- Sign-up says when an email already has an account (`EMAIL_ALREADY_REGISTERED`), as the
  design shows. Log in and password reset never reveal it.

## Session refresh

`POST /api/v1/auth/refresh` restores the session from the HttpOnly refresh cookie and
rotates it. It answers:

- `200` with `{ accessToken, accessTokenExpiresAt, candidate }`: the webapp opens Home, or
  onboarding while `candidate.onboardingCompleted` is false.
- `401 UNAUTHENTICATED`: no session (never signed in, signed out, 30 days unused, revoked,
  reused token, suspended account). The cookie is cleared; the webapp opens Log in.
- `5xx`: a temporary server problem. The cookie is kept and the webapp retries.
