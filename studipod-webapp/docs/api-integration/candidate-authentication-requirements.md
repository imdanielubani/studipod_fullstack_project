# Candidate authentication: requirements for the backend

**Status:** the webapp screens are built (design `10 · Authentication & Account`).
**Refresh is live:** `POST /auth/refresh` (backend `src/gateway/candidate-auth`), used by the
splash screen. The other operations are still requirements; the webapp defines the
**operations** it needs, not HTTP routes. Code: `src/features/authentication/api/contract.ts`
and `http-auth-api.ts`, which implements each operation as its backend route ships; the rest
stay "unavailable".

With `NEXT_PUBLIC_AUTH_MOCK=false` and `NEXT_PUBLIC_API_URL` set, the real API is used.
Development can still use the built-in mock (`NEXT_PUBLIC_AUTH_MOCK=true`) for the screens
whose routes are not built yet; the mock then answers refresh too.

## Operations

| Operation                  | Input                                                   | Success                     | Errors the screens handle                                                     |
| -------------------------- | ------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------- |
| Sign up                    | first name, last name, email, password, accepted terms  | Session (unverified)        | `EMAIL_ALREADY_REGISTERED`                                                    |
| Log in                     | email, password, remember (30 days or browser session)  | Session                     | `INVALID_CREDENTIALS` (`attemptsRemaining`), `ACCOUNT_LOCKED` (`lockedUntil`) |
| Log in with Google / Apple | provider (pop-up)                                       | Session                     | `SSO_CANCELLED`, `SSO_EMAIL_HAS_PASSWORD` (`email`)                           |
| Refresh                    | refresh cookie                                          | Session                     | 401 when signed out                                                           |
| Verify email               | 6-digit code                                            | Candidate (`emailVerified`) | `CODE_INCORRECT`, `CODE_ATTEMPTS_EXCEEDED`                                    |
| Resend verification        | none                                                    | `resendAvailableAt`         | `RESEND_TOO_SOON` (`resendAvailableAt`)                                       |
| Request password reset     | email                                                   | always success              | none (never reveals whether the email is registered)                          |
| Validate reset link        | token                                                   | account email               | `RESET_LINK_INVALID`                                                          |
| Reset password             | token, new password, log out other devices (default on) | none                        | `RESET_LINK_INVALID`                                                          |
| Log out                    | all devices (default off)                               | none                        | none                                                                          |
| Delete account             | password                                                | none                        | `PASSWORD_INCORRECT`                                                          |

The session's candidate includes `onboardingCompleted`: until it is true, logging in leads to
`/onboarding` (see [onboarding requirements](candidate-onboarding-requirements.md)).

Errors use the standard envelope `{ error: { code, message, details, meta, requestId } }`.
No connection and 5xx responses show "Can’t reach StudiPod" / "Something went wrong".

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
- Deleting an account needs "DELETE" plus the password (or Google / Apple).

## Points to agree with the backend

The design and the backend plan differ here; the webapp follows the design until agreed.

1. **Existing email on sign-up.** The design shows "This email already has an account".
   The backend plan says registration responses must not reveal whether an email is
   registered. One of them has to change.
2. **Reset link lifetime.** Design: 1 hour. Backend plan: 30 minutes.
3. **Lockout.** Design: 5 tries, then 15 minutes. Backend plan: rate limited per IP and account.
4. **Session length without "Keep me logged in".** Needs a session cookie (no `Max-Age`)
   for the refresh token when `remember` is false.
5. **Verification by link.** The email link needs its own endpoint; the webapp currently
   verifies by code only.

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
| Wrong password on delete     | Any password except the account’s                                 |

The mock keeps its state in memory, so a page reload starts again from the seeded account.
