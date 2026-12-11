# Candidate authentication: requirements for the backend

**Status:** connected. The backend serves every operation below
(studipod-backend `src/gateway/candidate-auth`, Swagger tag "Candidate authentication").
Code: `src/features/authentication/api/contract.ts` and `http-auth-api.ts`.

With `NEXT_PUBLIC_AUTH_MOCK=false` and `NEXT_PUBLIC_API_URL` set, every screen uses the real
API. Development can still use the built-in mock (`NEXT_PUBLIC_AUTH_MOCK=true`).

| Operation              | Route (`POST <API_URL>/…`)                                    | Auth                    |
| ---------------------- | ------------------------------------------------------------- | ----------------------- |
| Sign up                | `auth/sign-up` (201)                                          | Origin + `X-Request-Id` |
| Log in                 | `auth/log-in`                                                 | Origin + `X-Request-Id` |
| Refresh                | `auth/refresh`                                                | Refresh cookie          |
| Log out                | `auth/log-out` (204), body `{ allDevices }`                   | Refresh cookie + token  |
| Verify email           | `auth/email/verify`                                           | Access token            |
| Resend verification    | `auth/email/resend`                                           | Access token            |
| Request password reset | `auth/password/forgot` (202)                                  | None                    |
| Validate reset link    | `auth/password/reset/validate`                                | None                    |
| Reset password         | `auth/password/reset` (204)                                   | None                    |
| Google                 | Google pop-up, then `auth/oauth/google` with the code         | Origin + `X-Request-Id` |
| Apple                  | Firebase pop-up, then `auth/oauth/firebase` with the ID token | Origin + `X-Request-Id` |

Routes needing the access token refresh once and retry if it has expired.

Google: `src/features/authentication/api/google-sign-in.ts` opens Google's own pop-up
(Google Identity Services, authorization code flow, scopes `openid email profile`, a random
`state` checked on the reply) and sends the one-time code to the API, which exchanges it with
Google and starts the usual StudiPod session. Google's script is loaded with the log-in and
sign-up screens so a press opens the pop-up at once (browsers block late pop-ups). It needs
`NEXT_PUBLIC_GOOGLE_CLIENT_ID`; without it the button reports "unavailable".

Apple: `src/features/authentication/api/firebase-sign-in.ts` opens Apple through Firebase
Authentication (loaded only when the button is pressed, no Firebase session kept), asking for
`email` and `name`, and sends the ID token to the API. It needs the `NEXT_PUBLIC_FIREBASE_*`
variables; without them the button reports "unavailable".

The API finds or creates the account by email and refuses a sign-in without one.
Closing the pop-up gives `SSO_CANCELLED`; an email that already has a password gives
`SSO_EMAIL_HAS_PASSWORD` with `meta.email`; a sign-in the API refuses gives `SSO_FAILED`
with `meta.reason` (`NO_EMAIL`, `EMAIL_NOT_VERIFIED`, `INVALID_CODE`, `INVALID_TOKEN`,
`UNSUPPORTED_PROVIDER`), shown as "{provider} sign-in didn't go through" with the reason.
Google and Firebase set-up: `studipod-backend/docs/integrations/integrations.md`.

## Operations

| Operation                  | Input                                                   | Success                     | Errors the screens handle                                                     |
| -------------------------- | ------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------- |
| Sign up                    | first name, last name, email, password, accepted terms  | Session (unverified)        | `EMAIL_ALREADY_REGISTERED`                                                    |
| Log in                     | email, password, remember (30 days or browser session)  | Session                     | `INVALID_CREDENTIALS` (`attemptsRemaining`), `ACCOUNT_LOCKED` (`lockedUntil`) |
| Log in with Google / Apple | provider (pop-up)                                       | Session                     | `SSO_CANCELLED`, `SSO_EMAIL_HAS_PASSWORD` (`email`), `SSO_FAILED` (`reason`)  |
| Refresh                    | refresh cookie                                          | Session                     | 401 when signed out                                                           |
| Verify email               | 6-digit code                                            | Candidate (`emailVerified`) | `CODE_INCORRECT`, `CODE_ATTEMPTS_EXCEEDED`                                    |
| Resend verification        | none                                                    | `resendAvailableAt`         | `RESEND_TOO_SOON` (`resendAvailableAt`)                                       |
| Request password reset     | email                                                   | always success              | none (never reveals whether the email is registered)                          |
| Validate reset link        | token                                                   | account email               | `RESET_LINK_INVALID`                                                          |
| Reset password             | token, new password, log out other devices (default on) | none                        | `RESET_LINK_INVALID`                                                          |
| Log out                    | all devices (default off)                               | none                        | none                                                                          |

The session's candidate includes `onboardingCompleted`: until it is true, logging in leads to
`/onboarding` (see [onboarding requirements](candidate-onboarding-requirements.md)). It
also includes `homeIntroSeen`: while it is false, Home shows the welcome and tour once. An
API without the field is read as `true`, so an older backend never shows the intro.

Errors use the standard envelope `{ error: { code, message, details, meta, requestId } }`.
No connection and 5xx responses show "We can’t connect to StudiPod" / "Something went wrong on our end", each with Try again; 5xx also points to support. Blocked and suspended accounts get Contact support instead of Try again.

## Rules from the design

- Passwords: at least 8 characters, with a letter, a number and a special character (anything
  that is not a letter, digit or space). The backend must enforce the same rule.
- Log in: 5 wrong tries pause logging in for 15 minutes; the message never says which field was wrong.
- "Keep me logged in": 30-day session; unticked, the session ends when the browser closes.
- Email verification: a 6-digit code and a link in one email, valid 24 hours; a new code
  every 60 seconds; 5 wrong codes, then "Wait 10 minutes". Unverified candidates can browse
  but not book or message.
- Password reset: same confirmation whether or not the email exists; links work once and
  expire after 1 hour; resetting logs out other devices by default.
- Candidates can't delete their own account: Settings › Delete account asks StudiPod
  (`GET`/`POST`/`DELETE /account/deactivation-request`, see
  `src/features/settings/api/http-deactivation-api.ts`). StudiPod answers within 30 days.
  Logging in to a closed account within 30 days reopens it: the session has
  `accountRestored: true` and Log in goes to `/account-restored`.
- Blocked and suspended accounts can't log in (`ACCOUNT_BLOCKED`, `ACCOUNT_SUSPENDED`, 403).

## Points agreed with the backend

The backend follows the design on each of these:

1. **Existing email on sign-up:** answered with `EMAIL_ALREADY_REGISTERED` (409). Log in and
   password reset still never reveal whether an email has an account.
2. **Reset link lifetime:** 1 hour.
3. **Lockout:** 5 wrong passwords, then 15 minutes (`ACCOUNT_LOCKED`, 429, `meta.lockedUntil`),
   plus the per-IP rate limit.
4. **Session without "Keep me logged in":** a browser-session cookie (no `Max-Age`).
5. **Verification by link:** the email carries the code and a link to the Verify email
   screen, where the code is entered. There is no separate link-only verification.

Extra codes the screens may receive: `ACCOUNT_SUSPENDED` (403, log in with the right
password on a suspended account), `EMAIL_ALREADY_VERIFIED` (409, resend after verifying),
and `CODE_INCORRECT` with `meta.reason: "EXPIRED"` for a code older than 24 hours.

## Development mock

`src/features/authentication/api/mock-auth-api.ts`. Seeded account:
`daniel.ubani@nhs.net` / `Password123`.

| To see                       | Do this                                                           |
| ---------------------------- | ----------------------------------------------------------------- |
| Wrong password, then lockout | Log in with a wrong password (5 times to lock)                    |
| No connection                | Use any email starting `offline@`                                 |
| Email already registered     | Sign up with `daniel.ubani@nhs.net`                               |
| Wrong code / too many tries  | Any code except `123456` (5 times for "Too many tries")           |
| Couldn’t send the reset link | Forgot password with an email starting `error@`                   |
| Reset link expired           | `/reset-password?token=expired` (any other token is valid)        |
| Provider sign-in             | Google completes; Apple shows "This email already has a password" |
| Blocked / suspended account  | Log in with an email starting `blocked@` or `suspended@`          |
| Wrong password on delete     | Any password except the account’s (Settings › Delete account)     |

The mock keeps its state in memory, so a page reload starts again from the seeded account.
