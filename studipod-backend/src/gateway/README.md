# Webapp gateway

Everything the candidate webapp (`studipod-webapp`, the PWA) calls on the backend lives in
this folder. Admin dashboard routes stay under `src/modules/authentication/admin` and
`/api/v1/admin`; the webapp never calls them, and these routes never accept admin tokens.

| Folder            | Routes                      | Used by                         |
| ----------------- | --------------------------- | ------------------------------- |
| `candidate-auth/` | `POST /api/v1/auth/refresh` | Splash screen (every app start) |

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

## Session refresh

`POST /api/v1/auth/refresh` restores the session from the HttpOnly refresh cookie and
rotates it. It answers:

- `200` with `{ accessToken, accessTokenExpiresAt, candidate }`: the webapp opens Home, or
  onboarding while `candidate.onboardingCompleted` is false.
- `401 UNAUTHENTICATED`: no session (never signed in, signed out, 30 days unused, revoked,
  reused token, suspended account). The cookie is cleared; the webapp opens Log in.
- `5xx`: a temporary server problem. The cookie is kept and the webapp retries.

Sessions are created by Log in and Sign up, which come next; until then every start
answers `401`.
