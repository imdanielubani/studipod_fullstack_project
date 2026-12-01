# Authentication

**Status:** administrator authentication implemented; candidate authentication not started.

**Responsibility:** sign-in, emailed sign-in codes, access and refresh tokens with rotation, sign-out, password reset and setup links, session revocation, and the administrator's own account (profile, sessions, sign-in activity, change password).

| Path                                    | Contents                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| `admin/admin-auth.controller.ts`        | `/api/v1/admin/auth/*` endpoints (contract owned by the admin dashboard)              |
| `admin/admin-sign-in.service.ts`        | Password step, emailed code, resend, lockout handling                                 |
| `admin/admin-session.service.ts`        | Sessions, access tokens, refresh rotation and reuse detection, sign-out               |
| `admin/admin-password.service.ts`       | Forgot password, reset and setup links                                                |
| `admin/admin-access-request.service.ts` | "Request access" for staff without a role                                             |
| `admin/account/`                        | `/api/v1/admin/me/*`: My profile and Security pages (contract owned by the dashboard) |
| `admin/guards/admin-auth.guard.ts`      | `AdminAuthGuard`, `PermissionsGuard`, `@RequirePermissions`, `@CurrentAdministrator`  |
| `password/`                             | Argon2id hashing, password policy, breached-password check                            |

Design and rules: [authentication-architecture.md](../../../docs/security/authentication-architecture.md).
