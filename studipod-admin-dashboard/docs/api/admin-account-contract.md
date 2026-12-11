# Admin account contract (My profile and Security)

> **Status:** implemented in `studipod-backend` (`src/modules/authentication/admin/account/`);
> the OpenAPI document at `/api/docs` lists these routes under "Admin account".
> The code source of truth is `src/features/account/api/contract.ts`. Any change must update
> that file, this document and the backend together.

These endpoints act on the **signed-in administrator's own account**. Every request carries
the access token (`Authorization: Bearer …`). Paths are relative to `NEXT_PUBLIC_API_URL`, use
the standard envelopes from `studipod-backend/docs/api/api-architecture.md` and the optional
`error.meta` object described in the
[authentication contract](admin-authentication-contract.md#proposed-envelope-addition-errormeta).
Every change made through them must be written to the audit log.

## Endpoints

| Method | Path                                         | Body                                                     | Success (`data`)                                                      |
| ------ | -------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------- |
| GET    | `admin/me/profile`                           | none                                                     | Profile (below)                                                       |
| PATCH  | `admin/me/profile`                           | `{ firstName, lastName, displayName, jobTitle, phone? }` | Profile                                                               |
| GET    | `admin/me/sessions`                          | none                                                     | `Session[]`, this device first                                        |
| DELETE | `admin/me/sessions/{sessionId}`              | none                                                     | `204`; revokes that session's refresh family                          |
| POST   | `admin/me/sessions/sign-out-others`          | none                                                     | `{ signedOutCount }`                                                  |
| GET    | `admin/me/sign-in-activity`                  | none                                                     | `SignInEvent[]` from the last 30 days, newest first                   |
| POST   | `admin/me/sign-in-activity/{eventId}/report` | none                                                     | `204`; flags a failed attempt as "This wasn't me" and alerts security |
| POST   | `admin/me/password`                          | `{ currentPassword, newPassword }`                       | `{ otherSessionsSignedOut }`; revokes every other session             |
| PUT    | `admin/me/photo`                             | multipart/form-data, one file in `photo`                 | Profile, with the new `photoUrl`                                      |
| DELETE | `admin/me/photo`                             | none                                                     | `204`; shows initials again                                           |

### Profile

```json
{
  "id": "adm_01HV3QK9",
  "email": "daniel.ubani@studipod.com",
  "firstName": "Daniel",
  "lastName": "Ubani",
  "displayName": "Daniel Ubani",
  "jobTitle": "Platform Lead",
  "phoneMasked": "+234 803 ••• 4214",
  "photoUrl": "https://cdn.studipod.com/admins/01a23106-…/photo-4f1c….webp",
  "status": "ACTIVE",
  "roles": ["super-admin"],
  "permissionCount": 52,
  "sensitivePermissionCount": 9,
  "memberSince": "2026-01-12T09:30:00.000Z",
  "timeZone": "Africa/Lagos",
  "lastSignIn": { "at": "2026-12-01T08:14:00.000Z", "location": "Lagos" },
  "password": { "lastChangedAt": "2026-10-20T12:00:00.000Z", "maxAgeDays": 90 }
}
```

- `displayName`, `jobTitle` and `phoneMasked` are `null` until the administrator sets them.
- The phone number is never returned in full. `PATCH` omits `phone` to keep the saved number,
  sends `null` to remove it, or sends a new number in international format (`+` and 8–15 digits).
- The work email, roles and status are read-only here; only Super Admins change them.
- `photoUrl` is a square 512 px WebP, or `null` (show initials). The session's `administrator`
  carries the same `photoUrl`, so the sidebar and account menu show it too.

### Profile photo

JPG, PNG or WebP, at most 5 MB, at least 128 × 128 pixels. The server detects the type from the
file contents, rotates the photo upright, crops a centred square, resizes it and removes its
metadata (camera details and location). Each upload gets a new URL, so it can be cached for good.

| Code                  | Status | `meta`                                                        |
| --------------------- | ------ | ------------------------------------------------------------- |
| `VALIDATION_FAILED`   | 400    | No file in `photo`, or extra fields or files                  |
| `PHOTO_TOO_LARGE`     | 413    | `{ maxBytes }`                                                |
| `PHOTO_INVALID`       | 422    | `{ reason: NOT_AN_IMAGE \| UNSUPPORTED_FORMAT \| TOO_SMALL }` |
| `SERVICE_UNAVAILABLE` | 503    | File storage is not configured on the server                  |

### Session

```json
{
  "id": "ses_…",
  "device": { "label": "Chrome on Windows 11", "kind": "DESKTOP" },
  "location": "Lagos, NG",
  "ipMasked": "102.89.•••.14",
  "lastActiveAt": "2026-12-01T16:45:00.000Z",
  "isCurrent": true
}
```

`kind` is `DESKTOP`, `MOBILE` or `TABLET`. The current session cannot be signed out from this
list (the administrator uses Sign out instead).

### SignInEvent

```json
{
  "id": "evt_…",
  "type": "SIGN_IN_FAILED",
  "at": "2026-11-30T22:41:00.000Z",
  "deviceLabel": null,
  "location": "Ibadan, NG",
  "ipMasked": "41.58.•••.7",
  "failureReason": "WRONG_PASSWORD",
  "otherSessionsSignedOut": null,
  "reportedAt": null
}
```

`type` is `SIGN_IN_SUCCEEDED`, `SIGN_IN_FAILED` or `PASSWORD_CHANGED`. `failureReason`
(`WRONG_PASSWORD`, `WRONG_CODE`, `ACCOUNT_LOCKED`) is set for failed attempts only;
`otherSessionsSignedOut` for password changes only.

## Errors the screens handle

| Code                        | Status | `meta`                  | Where                                                          |
| --------------------------- | ------ | ----------------------- | -------------------------------------------------------------- |
| `VALIDATION_FAILED`         | 400    | —                       | `PATCH profile`: `fieldErrors[].field` highlights those fields |
| `INVALID_CREDENTIALS`       | 400    | `{ attemptsRemaining }` | Change password: wrong current password                        |
| `ACCOUNT_LOCKED`            | 423    | `{ lockedUntil }`       | Change password: 5 wrong attempts lock for 15 minutes          |
| `PASSWORD_POLICY_VIOLATION` | 422    | `{ rule }`              | Change password: same rules as password reset                  |

Also returned, and shown as a general failure:

| Code              | Status | Where                                                                |
| ----------------- | ------ | -------------------------------------------------------------------- |
| `NOT_FOUND`       | 404    | Sign out a session, or report an event, that is not yours or unknown |
| `CURRENT_SESSION` | 409    | Sign out the session making the request (use Sign out instead)       |

Any other failure shows "Try again" with the `requestId` as the reference to quote.

## Backend behaviour worth knowing

- `id` is the administrator's UUID. `phoneMasked` shows the first 3 and last 4 digits
  (`+234 ••• 4214`). Device labels name the browser and system only (`Chrome on Windows`):
  browsers report Windows 10 and 11 the same way.
- `PATCH profile` also accepts `displayName` and `jobTitle` omitted (kept as saved) and treats an
  empty string like `null`. The server reports the failed rule in `issue` (for example
  `maxLength`), not a sentence; `describeServerIssue` in `schemas/profile-schema.ts` turns it
  into the message shown on the field.
- `location` is filled only behind Cloudflare (visitor location headers); locally it is `null`.
- Sign-in activity covers sign-ins, wrong passwords, wrong codes, attempts while locked and
  password changes. Reporting the same attempt twice is accepted and changes nothing.
- Wrong current passwords count towards the same 5-attempt lock as sign-in.
- `password.maxAgeDays` is informational: the backend does not yet force a change.

## Development mock

With `NEXT_PUBLIC_AUTH_MOCK=true` (development builds only) the dashboard uses an in-memory
mock of these endpoints. Sign in as `daniel.ubani@studipod.com` for the full profile, or as one
of these (same mock password) to see the other states:

| Email                         | Shows                                                         |
| ----------------------------- | ------------------------------------------------------------- |
| `new.admin@studipod.com`      | Profile not set up yet; only this device; no sign-in activity |
| `profile-error@studipod.com`  | The profile fails to load (reference `err_7d21c`)             |
| `sessions-error@studipod.com` | Active sessions fail to load (reference `err_3a9f0`)          |

In the mock, the current password for Change password is the mock sign-in password.
