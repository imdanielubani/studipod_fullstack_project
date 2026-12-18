# Authentication architecture

> **Status:** administrator authentication is **implemented** (`src/modules/authentication/admin/`).
> Candidate authentication is **implemented** in the webapp gateway (`src/gateway/candidate-auth/`):
> sign-up, log in, Google (directly with Google) and Apple (through Firebase), refresh, log out, email verification, password
> reset and account deletion.

## Two separate realms

| Realm         | Client          | Accounts table   | Token audience    | Secrets                                               |
| ------------- | --------------- | ---------------- | ----------------- | ----------------------------------------------------- |
| Candidate     | Webapp          | `users`          | `studipod-webapp` | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`             |
| Administrator | Admin dashboard | `administrators` | `studipod-admin`  | `JWT_ADMIN_ACCESS_SECRET`, `JWT_ADMIN_REFRESH_SECRET` |

Administrators are not candidates with a flag. Separate tables, secrets and audiences mean a stolen candidate token cannot reach admin routes, and a candidate account can never be promoted to admin by a data bug.

## Administrator authentication (implemented)

The HTTP contract (paths, payloads, error codes) is owned by the dashboard: `studipod-admin-dashboard/docs/api/admin-authentication-contract.md`. All routes live under `/api/v1/admin/auth/`.

### Rules

| Rule                  | Value                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Who can be an admin   | Accounts on `ADMIN_EMAIL_DOMAIN` (`studipod.com`) with at least one role and status `ACTIVE`                                    |
| Second step           | 6-digit code emailed to the work address (not an authenticator app); valid 10 minutes                                           |
| Code attempts         | 5 per code; a resend issues a new code and is allowed after 45 seconds, at most 5 times per challenge                           |
| Challenge lifetime    | 30 minutes from the correct password; a new sign-in replaces any earlier challenge                                              |
| Lockout               | 5 failed passwords lock the email for 15 minutes; active Super Admins are emailed                                               |
| Session               | Ends after 24 hours without use (`JWT_ADMIN_REFRESH_TTL`); no absolute maximum length                                           |
| Access token          | JWT HS512, 10 minutes (`JWT_ADMIN_ACCESS_TTL`), claims `sub`, `sid`, `roles`, `aud`, `iss`, `jti`                               |
| Passwords             | 12–128 characters, at least 1 uppercase letter and 1 special character, not containing the name or email, not in a known breach |
| Reset link            | Single use, 30 minutes; a reset signs the account out everywhere                                                                |
| Setup link (new user) | Single use, 72 hours (same mechanism as reset)                                                                                  |

These values are constants in `src/modules/authentication/admin/admin-auth.constants.ts`; the dashboard copy depends on them.

### Flow

1. **Password step** (`sign-in`): the email lock is checked first; then the Argon2id hash is verified. Unknown emails are verified against a dummy hash so the response time, status and shape (`INVALID_CREDENTIALS` with `attemptsRemaining`) are the same as for real accounts. Locks are keyed by the email whether or not an account exists.
2. **Role check:** correct credentials without a role (or a disabled account) return `ADMIN_ACCESS_DENIED` (`NO_ADMIN_ROLE`). Active staff also get a 30-minute signed `accessRequestToken`; `access-requests` turns it into one pending request and emails the Super Admins.
3. **Code step** (`sign-in/verify`): the code is compared in constant time against an HMAC digest bound to the challenge ID. Success consumes the challenge atomically, creates a session and sets the refresh cookie.
4. **Refresh with rotation** (`refresh`): every refresh replaces the refresh token. Presenting an already-replaced token more than 10 seconds after its rotation (the grace window covers two tabs refreshing together) revokes the whole session and is audited as token theft.
5. **Sign-out** revokes the session named by the refresh cookie and by the access token, and clears the cookie.
6. **Every admin request** (`AdminAuthGuard`) re-checks that the session is not revoked or idle and that the account still has console access, so sign-out, a disabled account or a removed role take effect immediately, not when the access token expires.

### Storage

| Data                   | Where                                            | Form                                                                |
| ---------------------- | ------------------------------------------------ | ------------------------------------------------------------------- |
| Password               | `administrators.password_hash`                   | Argon2id (parameters stored in the hash)                            |
| Sign-in code           | `admin_sign_in_challenges.code_digest`           | HMAC-SHA256 with `JWT_ADMIN_REFRESH_SECRET`                         |
| Refresh token          | `admin_refresh_tokens.token_digest`              | HMAC-SHA256; raw value only in the cookie                           |
| Reset and setup links  | `admin_password_reset_tokens.token_digest`       | HMAC-SHA256; raw value only in the email                            |
| Failed attempts, locks | Valkey `admin-auth:*`, keyed by SHA-256 of email | Counters with expiry, shared by all replicas                        |
| Security events        | `audit_logs`                                     | Append-only rows with IP, user agent, request ID, location          |
| "This wasn't me" flags | `admin_sign_in_reports`                          | One row per reported audit entry (the log itself stays append-only) |
| Profile phone          | `administrators.phone`                           | Plain text; the API only ever returns it masked (`+234 ••• 4214`)   |

### Refresh cookie and CSRF

`studipod_admin_refresh`: `HttpOnly`, `SameSite=Strict`, `Secure` (except local development over plain HTTP), `Path=/api/v1/admin/auth`, max-age 24 hours. `refresh` and `sign-out` are the only cookie-authenticated routes; `TrustedOriginGuard` requires an `Origin` from `CORS_ALLOWED_ORIGINS` and the `X-Request-Id` header, which a cross-site page cannot send without a CORS preflight that the allowlist rejects.

### Roles and permissions

- Permission keys use `<area>.<action>` (for example `users.view`) and must match the dashboard's `src/config/navigation.ts`. The catalogue is `src/modules/admin/permissions/permission-catalogue.ts`.
- On every start, `PermissionCatalogueSync` upserts the catalogue and grants every permission to the `super-admin` role. Other roles are managed by Super Admins (role management is a later feature).
- Admin routes use `@UseGuards(AdminAuthGuard, PermissionsGuard)` and `@RequirePermissions('users.view')`; permissions are resolved from the database, never trusted from the token.

### Creating administrators

There is no self-registration. `pnpm admin:create --email … --first-name … --last-name … [--role super-admin]` (after `pnpm build`) creates the account without a password and emails a 72-hour setup link. Invitations from the dashboard will reuse the same setup-link mechanism.

### The administrator's own account (My profile and Security)

Contract: `studipod-admin-dashboard/docs/api/admin-account-contract.md`. Routes live under `/api/v1/admin/me/` (`src/modules/authentication/admin/account/`) and need only `AdminAuthGuard`: every administrator manages their own account, so no permission is required. They use the access token, not the cookie, so `TrustedOriginGuard` is not needed.

- **Profile:** names (required, at most 50 characters), display name (2–60), job title (at most 80) and an international phone number (`+` and 8–15 digits). Email, roles and status are read-only here. Changes are audited with field names only.
- **Sessions:** lists sessions that are neither revoked nor idle, this device first, with a device label from the user agent (for example "Chrome on Windows"; Windows 10 and 11 cannot be told apart) and a masked IP. Signing out another session revokes it at once (`SIGNED_OUT_BY_OWNER`); the current session cannot be signed out from the list (`409 CURRENT_SESSION`).
- **Sign-in activity:** built from the audit log for the last 30 days (at most 100 events): sign-ins, wrong passwords, wrong codes, attempts while locked and password changes. Attempts made while the email was locked are matched by email, because they are recorded before the account is looked up. Reporting a failed attempt as "This wasn't me" stores one flag and emails every active Super Admin; repeats change nothing.
- **Change password:** checks the current password against the same Valkey failure counter as sign-in, so 5 wrong current passwords lock the account for 15 minutes. A wrong current password answers `400 INVALID_CREDENTIALS` (not 401, which would sign the dashboard out). On success every other session is revoked, outstanding reset links and sign-in codes are cancelled, and the owner is emailed.
- **Password age:** the profile reports `maxAgeDays: 90` so the dashboard can warn; the backend does not force a change yet.
- **Profile photo:** `PUT /admin/me/photo` takes one multipart file (JPG, PNG or WebP, at most 5 MB, at least 128 px). The type is detected from the contents, never the name; SVG is refused. Sharp rotates it upright, crops a centred square, resizes it to 512 px and saves WebP without metadata (camera details and GPS removed). It goes to the public bucket under a new key each time (`admins/<id>/photo-<uuid>.webp`, cached for a year) and the old one is deleted. `photoUrl` appears on the profile and on the session's administrator. Uploads go through the API, not a presigned URL, because the API has to decode and re-encode the image anyway. When storage is not configured the endpoint answers `503`.
- **Sensitive permissions:** `SENSITIVE_PERMISSION_KEYS` in the permission catalogue lists the permissions counted as sensitive on the profile.

### Not yet covered

- `ADMIN_ACCESS_DENIED` with reason `NOT_STAFF` (a candidate signing in to the admin console) needs the candidate `users` table; until then such credentials simply fail as `INVALID_CREDENTIALS`.
- Automatic disabling after 60 days of inactivity, the second-Super-Admin approval rule and invitations belong to administrator management.

## Candidate sessions (implemented)

- Code lives in the webapp gateway, `src/gateway/` (see its README): every route the webapp calls.
- Tables: `users` (candidate accounts), `user_sessions` (one per browser or installed app, with `persistent` for "Keep me logged in"), `user_refresh_tokens` (HMAC digests keyed with `JWT_REFRESH_SECRET`).
- `POST /api/v1/auth/refresh`: the webapp calls it on every start or reload to restore the session (behind the splash screen on the first open in a tab, quietly on later reloads). It rotates the refresh token with the same single-use rotation and reuse detection as administrators, with a 30-second grace (two tabs starting together, or the webapp retrying after an 8-second timeout), and returns `{ accessToken, accessTokenExpiresAt, candidate }`. A refused session is `401 UNAUTHENTICATED` and clears the cookie; a server error (5xx) keeps the cookie so the webapp's retry can still succeed.
- Cookie `studipod_refresh`: `HttpOnly`, `SameSite=Strict`, `Secure` (except local plain HTTP), `Path=/api/v1/auth`, max-age 30 days; no max-age (ends with the browser) when the session is not persistent. `TrustedOriginGuard` applies, so the webapp origin must be in `CORS_ALLOWED_ORIGINS`.
- Access token: HS512, audience `studipod-webapp`, 15 minutes, claims `sub`, `sid`, `jti`. Admin routes reject it (different secret and audience).
- Sessions end after 30 days without a refresh, on token reuse, or when the account is suspended.
- Refresh uses the general rate limit, not the strict sign-in one: it runs on every app start and many candidates may share one hospital network.
- Startup refuses to run if any two of the four token secrets are equal.

## Candidate authentication (implemented)

Rules and routes: [`src/gateway/README.md`](../../src/gateway/README.md). Differences from the original plan, following the webapp design:

- Sign-up reports `EMAIL_ALREADY_REGISTERED` (the design shows "This email already has an account"). Log in, the 5-try pause and password reset still reveal nothing.
- Wrong passwords: 5 per email, then a 15-minute pause (in Valkey, the same atomic counting as administrators), on top of the per-IP rate limit.
- Reset links last 1 hour (design), single use, digests only; resetting logs out every device unless the candidate unticks it.
- Email verification uses a 6-digit code (24 hours; 5 wrong codes lock it for 10 minutes and a resend does not lift the lock). The email links to the Verify email screen.
- Unverified email sign-ups get two reminders from the worker, about 24 hours and 3 days after sign-up, each with a new code issued under the resend rules (the 60-second cooldown and any lock apply). Each is claimed with a conditional update of `users.verify_reminders`, so it is sent once. Google and Apple accounts, and accounts that aren't active, never get them.
- The "email verified" email is sent once, by the request that moves `email_verified_at` from null to set (`updateMany ... where email_verified_at is null`): entering the code, or a Google or Apple log in that creates or verifies the account.
- "Keep me logged in" off gives a browser-session cookie (no `Max-Age`).

## Password hashing

Argon2id with `memoryCost=19456 KiB`, `timeCost=2`, `parallelism=1` (OWASP minimum), configurable via `ARGON2_*`. Parameters are stored in the hash string, so they can be raised later; hashes are upgraded on the next successful sign-in.

Administrator passwords must contain at least one uppercase letter (`\p{Lu}`) and one special character (anything that is not a letter, digit or space). The patterns live in `src/modules/authentication/password/password-policy.service.ts` and are mirrored by the dashboard's live checklist.

## Authorisation

- Candidate routes: a candidate-audience guard plus ownership checks in services (a candidate can only read their own bookings, conversations they belong to, and so on).
- Admin routes: `AdminAuthGuard` (admin audience, live session check) + `PermissionsGuard`.
- WebSocket connections authenticate with the same access token during the Socket.IO handshake (see [WebSocket architecture](../architecture/websocket-architecture.md)).
- Every admin action and every security event (sign-in, failed sign-in, lock, password change, token reuse, sign-out) writes an audit log entry.
