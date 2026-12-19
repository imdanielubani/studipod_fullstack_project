# Environment variables

| File                       | Purpose                                                            |
| -------------------------- | ------------------------------------------------------------------ |
| `.env.example`             | Complete reference of every variable                               |
| `.env.development.example` | Working local values matching `docker-compose.yml`; copy to `.env` |
| `.env.production.example`  | Production and staging shape; values are entered in Dokploy        |

Configuration is read once at startup by the typed loaders in `src/config/` and injected through `ConfigService` (for example `config.getOrThrow('jwt.candidate.accessSecret')`). Code outside `src/config/` must not read `process.env` directly. In `staging` and `production` (`APP_ENV`) the `.env` file is ignored and only the container environment is used.

Startup validation (fail fast when a required secret is missing or too short in staging or production) is added with the first module that consumes these values.

## Reference

Legend: **S** = secret (unique per environment, never logged).

### Application (`app`)

| Variable                                                            | Default                 | Description                                              |
| ------------------------------------------------------------------- | ----------------------- | -------------------------------------------------------- |
| `NODE_ENV`                                                          | `development`           | Node/library behaviour (`production` in deployed images) |
| `APP_ENV`                                                           | `development`           | `development`, `test`, `staging` or `production`         |
| `HOST` / `PORT`                                                     | `0.0.0.0` / `3000`      | API listen address                                       |
| `WS_PORT`                                                           | `3001`                  | Socket.IO gateway port (`dist/websocket.main.js`)        |
| `API_PREFIX` / `API_VERSION`                                        | `api` / `1`             | Routes are served under `/api/v1`                        |
| `APP_PUBLIC_URL`                                                    | `http://localhost:3000` | Public API URL (links in emails, webhooks)               |
| `WEBAPP_URL` / `ADMIN_DASHBOARD_URL`                                | local ports             | Client URLs used in emails and redirects                 |
| `CORS_ALLOWED_ORIGINS`                                              | empty                   | Comma-separated exact origins                            |
| `TRUST_PROXY_HOPS`                                                  | `0`                     | Trusted proxy hops; `2` behind Cloudflare and Traefik    |
| `LOG_LEVEL`                                                         | `info`                  | Pino log level                                           |
| `SWAGGER_ENABLED`                                                   | `false`                 | Serve OpenAPI UI at `/api/docs`                          |
| `RATE_LIMIT_TTL_SECONDS` / `RATE_LIMIT_MAX` / `RATE_LIMIT_AUTH_MAX` | `60` / `100` / `10`     | Throttling window and limits                             |
| `ARGON2_MEMORY_KIB` / `ARGON2_TIME_COST` / `ARGON2_PARALLELISM`     | `19456` / `2` / `1`     | Argon2id cost parameters                                 |

### Database (`database`)

| Variable                                                    | Description                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` **S** / `POSTGRES_DB` | Container bootstrap credentials                                                                                                                                                                                                                                                                       |
| `DATABASE_URL` **S**                                        | Application connection (PgBouncer `studipod-pgbouncer:6432` in production)                                                                                                                                                                                                                            |
| `DIRECT_DATABASE_URL` **S**                                 | Direct PostgreSQL connection for Prisma Migrate (`studipod-postgres:5432`)                                                                                                                                                                                                                            |
| `DATABASE_POOL_MAX`                                         | Max connections per process (default 10)                                                                                                                                                                                                                                                              |
| `DATABASE_STATEMENT_TIMEOUT_MS`                             | Per-statement timeout (default 15000). Applied server-side with `ALTER ROLE ... SET statement_timeout`, never as a client startup parameter (PgBouncer rejects those). Applied server-side with `ALTER ROLE ... SET statement_timeout`, never as a client startup parameter (PgBouncer rejects those) |

### Redis / Valkey (`redis`)

| Variable               | Description                                  |
| ---------------------- | -------------------------------------------- |
| `REDIS_PASSWORD` **S** | Valkey `requirepass`                         |
| `REDIS_URL` **S**      | `redis://:<password>@studipod-valkey:6379/0` |
| `REDIS_KEY_PREFIX`     | Cache key prefix (`studipod:`)               |
| `BULLMQ_PREFIX`        | Queue key prefix (`studipod:queue`)          |

The API, the WebSocket gateway and the worker share `REDIS_URL` and `REDIS_KEY_PREFIX`: live events go through the Socket.IO Valkey adapter on channels starting with the prefix, online presence uses `<prefix>ws:online:<userId>`, and the `notifications` queue uses `BULLMQ_PREFIX`.

### JWT and cookies (`jwt`)

| Variable                                                 | Description                                                                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `JWT_ISSUER`                                             | `iss` claim                                                                                                                          |
| `JWT_CANDIDATE_AUDIENCE` / `JWT_ADMIN_AUDIENCE`          | `aud` claims per realm                                                                                                               |
| `JWT_ACCESS_SECRET` **S** / `JWT_ACCESS_TTL`             | Candidate access tokens (default 15m)                                                                                                |
| `JWT_REFRESH_SECRET` **S** / `JWT_REFRESH_TTL`           | Candidate refresh tokens (default 30d)                                                                                               |
| `JWT_ADMIN_ACCESS_SECRET` **S** / `JWT_ADMIN_ACCESS_TTL` | Admin access tokens (default 10m)                                                                                                    |
| `JWT_ADMIN_REFRESH_SECRET` **S**                         | HMAC key for stored admin refresh tokens, sign-in codes and reset links; must differ from the access secret                          |
| `JWT_ADMIN_REFRESH_TTL`                                  | Admin session idle limit (default 24h)                                                                                               |
| `COOKIE_SECRET` **S**                                    | Cookie signing secret (`@fastify/cookie`)                                                                                            |
| `TWO_STEP_ENCRYPTION_KEY` **S**                          | Encrypts candidates' two-step secrets (AES-256-GCM): 32 random bytes, base64 (`openssl rand -base64 32`). Checked at start-up        |
| `ADMIN_EMAIL_DOMAIN`                                     | Only this domain can hold admin accounts (default `studipod.com`)                                                                    |
| `PASSWORD_BREACH_CHECK_ENABLED`                          | Check new passwords against Have I Been Pwned (default `true`)                                                                       |
| `GOOGLE_CLIENT_ID`                                       | Google sign-in for candidates: Google Cloud OAuth client ID (public; same value as the webapp's `NEXT_PUBLIC_GOOGLE_CLIENT_ID`)      |
| `GOOGLE_CLIENT_SECRET` **S**                             | That client's secret; exchanges the sign-in code (`POST /auth/oauth/google`). Without both, Google sign-in answers `SSO_UNAVAILABLE` |

In staging and production the API refuses to start if an admin secret is missing, still a placeholder, or shorter than 32 characters.

### Calendars (`calendar`)

Settings › Connected accounts › Calendars (`src/modules/calendar/README.md`). All optional: a provider without a client ID and secret is listed with `available: false` (the webapp shows Not available yet) and the API starts as usual. Tokens are encrypted with a key derived from `TWO_STEP_ENCRYPTION_KEY`, so there is no separate key to set. Redirect URIs to register: `<APP_PUBLIC_URL>/api/v1/calendar/google/callback` and `<APP_PUBLIC_URL>/api/v1/calendar/microsoft/callback`.

| Variable                                 | Description                                                                                                                                                                                                |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GOOGLE_CALENDAR_CLIENT_ID`              | Google Cloud OAuth client (Web application) for Google Calendar. Empty: the sign-in client (`GOOGLE_CLIENT_ID`) is used, which needs the calendar redirect URI and the `calendar.events` scope added to it |
| `GOOGLE_CALENDAR_CLIENT_SECRET` **S**    | That client's secret. Empty: `GOOGLE_CLIENT_SECRET`                                                                                                                                                        |
| `MICROSOFT_CALENDAR_CLIENT_ID`           | Microsoft Entra app registration (Web platform) for Outlook. Delegated Microsoft Graph permission `Calendars.ReadWrite` (plus `offline_access`, `openid`, `email`)                                         |
| `MICROSOFT_CALENDAR_CLIENT_SECRET` **S** | That app's client secret (it expires: rotate it before its end date)                                                                                                                                       |
| `MICROSOFT_CALENDAR_TENANT`              | Which accounts can connect (default `common`: work, school and personal Microsoft accounts)                                                                                                                |

### Storage (`storage`)

| Variable                                          | Description                                                                                                                                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `R2_ACCOUNT_ID`                                   | Cloudflare account ID (derives the endpoint)                                                                                                                                                                             |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` **S** | R2 API token scoped to this environment's buckets                                                                                                                                                                        |
| `R2_ENDPOINT`                                     | Optional endpoint override                                                                                                                                                                                               |
| `R2_PRIVATE_BUCKET` / `R2_PUBLIC_BUCKET`          | Bucket names. The private bucket holds files sent in Messages (opened through signed links); without it sending files answers 503.                                                                                       |
| `R2_PUBLIC_BASE_URL`                              | Public bucket custom domain (`https://cdn.<domain>`); locally `http://localhost:9090/studipod-dev-public` (S3Mock). Profile photo uploads answer 503 until the R2 keys, endpoint, public bucket and this URL are all set |
| `STORAGE_SIGNED_URL_TTL_SECONDS`                  | Presigned URL lifetime (default 300)                                                                                                                                                                                     |
| `STORAGE_MAX_UPLOAD_BYTES`                        | Max upload size (default 10 MiB)                                                                                                                                                                                         |

### Payments, email, video, push

| Variable                                  | Namespace | Description                                                                                                     |
| ----------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------- |
| `STRIPE_SECRET_KEY` **S**                 | `payment` | Test key outside production                                                                                     |
| `STRIPE_WEBHOOK_SECRET` **S**             | `payment` | Webhook signing secret                                                                                          |
| `EMAIL_ASSETS_URL`                        | `email`   | Public HTTPS base of the default email images: logos, banners and social icons (default: `ADMIN_DASHBOARD_URL`) |
| `EMAIL_LOGO_URL`                          | `email`   | Default logo on light backgrounds (default: `<EMAIL_ASSETS_URL>/logos/studipod-logo.png`)                       |
| `EMAIL_LOGO_ON_DARK_URL`                  | `email`   | Default logo on dark backgrounds (default: `<EMAIL_ASSETS_URL>/logos/studipod-logo-reverse.png`)                |
| `EMAIL_SUPPORT_ADDRESS`                   | `email`   | Default support address in emails (default: `support@studipod.com`); changeable in Settings › Email templates   |
| `EMAIL_PROVIDER`                          | `email`   | `smtp`, `resend` or `log` (see below)                                                                           |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | `email`   | SMTP server (Hostinger: `smtp.hostinger.com`, `465`, `true`)                                                    |
| `SMTP_USER` / `SMTP_PASSWORD` **S**       | `email`   | Mailbox login                                                                                                   |
| `RESEND_API_KEY` **S**                    | `email`   | Resend API key                                                                                                  |
| `RESEND_WEBHOOK_SECRET` **S**             | `email`   | Resend webhook signing secret                                                                                   |
| `EMAIL_FROM` / `EMAIL_REPLY_TO`           | `email`   | Sender identity (with SMTP, `EMAIL_FROM` must be the `SMTP_USER` mailbox)                                       |

When `EMAIL_PROVIDER` is empty, SMTP is used if `SMTP_HOST` is set, otherwise Resend if `RESEND_API_KEY` is set, otherwise `log` (emails printed, not sent). `log` is refused in staging and production, and the API refuses to start if the chosen provider's settings are incomplete. With SMTP, the login is checked at start-up and a failure is logged.
| `LIVEKIT_URL` | `video` | `wss://<project>.livekit.cloud` |
| `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` **S** | `video` | Token signing credentials |
| `LIVEKIT_TOKEN_TTL_SECONDS` | `video` | Participant token lifetime (default 3600) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` **S** / `VAPID_SUBJECT` | `push` | Web Push keys (`VAPID_SUBJECT` is a `mailto:` or `https:` contact). All three are needed; without them push is not set up: `GET /notifications/preferences` says `push.isAvailable: false`, subscribing answers 409 `notifications.push_unavailable`, and push deliveries are logged as skipped with reason `not-set-up`. Needed by the API (public key) and the worker (sending) |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` **S** | `push` | Firebase service account: verifies Apple sign-in tokens (`POST /auth/oauth/firebase`) and sends FCM push. Without them, Apple sign-in answers `SSO_UNAVAILABLE` (Google sign-in does not use Firebase) |

### Deployment only (Dokploy compose)

| Variable        | Description                               |
| --------------- | ----------------------------------------- |
| `API_DOMAIN`    | Hostname for the API Traefik router       |
| `WS_DOMAIN`     | Hostname for the WebSocket Traefik router |
| `BACKEND_IMAGE` | Optional prebuilt image tag               |
