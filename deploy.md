# Deploying StudiPod on a Hostinger VPS with Dokploy

This guide takes StudiPod from an empty Hostinger VPS to three live apps:

| App                  | What it is                                   | Address (production)               | Dokploy type         |
| -------------------- | -------------------------------------------- | ---------------------------------- | -------------------- |
| **Backend**          | NestJS API, PostgreSQL, PgBouncer, Valkey    | `https://api.studipod.com`         | Compose              |
| **Candidate webapp** | Next.js app for candidates (installable PWA) | `https://app.studipod.com`         | Application (Docker) |
| **Admin dashboard**  | Next.js console for StudiPod staff           | `https://stuadminapp.studipod.com` | Application (Docker) |

All three are built by Dokploy straight from this GitHub repository and sit behind Traefik
(managed by Dokploy) and Cloudflare. Replace `studipod.com` with your own domain everywhere if
it differs.

Each app also has its own, more detailed guide. This file is the end-to-end order; the
per-app guides are the reference:

- Backend: [`studipod-backend/infrastructure/dokploy/README.md`](studipod-backend/infrastructure/dokploy/README.md)
  and [`studipod-backend/docs/deployment/`](studipod-backend/docs/deployment/)
- Webapp: [`studipod-webapp/infrastructure/dokploy/README.md`](studipod-webapp/infrastructure/dokploy/README.md)
- Admin dashboard: [`studipod-admin-dashboard/infrastructure/dokploy/README.md`](studipod-admin-dashboard/infrastructure/dokploy/README.md)

> **Never** commit `.env` files, the Firebase service-account JSON or any other secret. Every
> secret is typed into Dokploy, nowhere else.

---

## 1. Before you start

Have these ready (production values, separate from development and staging):

| Service                  | What you need                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Hostinger                | A VPS plan (see step 2)                                                                                      |
| Domain on **Cloudflare** | The domain's nameservers pointing at Cloudflare                                                              |
| GitHub                   | Access to this repository (Dokploy connects as a GitHub App)                                                 |
| Cloudflare **R2**        | Public and private buckets, an access key ([R2 setup](studipod-backend/infrastructure/cloudflare/README.md)) |
| Email (SMTP)             | A Hostinger mailbox for `EMAIL_FROM` and its SMTP password                                                   |
| **LiveKit Cloud**        | Project URL, API key and secret                                                                              |
| **Firebase**             | Web app config (4 public values) and a service-account key (Google / Apple sign-in)                          |
| **Stripe**               | Live secret key and webhook secret (when payments go live)                                                   |

---

## 2. Create the VPS with Dokploy pre-installed

1. hPanel → **VPS** → choose a plan. Dokploy builds every image on the server, and two Next.js
   builds plus PostgreSQL need memory:
   - **KVM 2 (2 vCPU, 8 GB RAM)**: minimum.
   - **KVM 4 (4 vCPU, 16 GB RAM)**: recommended for production.
2. Operating system: **OS with Panel → Ubuntu 24.04 with Dokploy**. (On an existing VPS:
   hPanel → VPS → **OS & Panel → Operating System** → pick _Dokploy_ and reinstall. This wipes
   the server.)
3. Add your **SSH public key** during set-up and choose a strong root password.
4. Pick the data-centre location closest to most candidates.
5. Note the VPS **IPv4 address** (hPanel → VPS → Overview).

When it finishes, Dokploy is running on `http://<VPS-IP>:3000`.

---

## 3. Secure the server

Connect: `ssh root@<VPS-IP>`.

1. **Updates and a non-root user**

   ```bash
   apt update && apt upgrade -y
   apt install -y unattended-upgrades && dpkg-reconfigure -plow unattended-upgrades
   adduser deploy && usermod -aG sudo deploy
   rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy
   ```

   Log in as `deploy` in a **second** terminal to confirm it works before the next step.

2. **SSH keys only.** In `/etc/ssh/sshd_config` set `PasswordAuthentication no` and
   `PermitRootLogin no`, then `systemctl restart ssh`.

3. **Swap** (protects builds from running out of memory):

   ```bash
   fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
   echo '/swapfile none swap sw 0 0' >> /etc/fstab
   ```

4. **Firewall.** Use the **Hostinger firewall** (hPanel → VPS → **Security → Firewall**), not
   only UFW: Docker publishes ports past UFW's rules, the Hostinger firewall sits in front of
   the server. Rules:

   | Port | Allow from                                   | Why                                      |
   | ---- | -------------------------------------------- | ---------------------------------------- |
   | 22   | Your own IP addresses                        | SSH                                      |
   | 80   | Anywhere (or Cloudflare ranges, see step 10) | HTTP → HTTPS redirect and certificates   |
   | 443  | Anywhere (or Cloudflare ranges, see step 10) | The apps                                 |
   | 3000 | Your own IP, **only until step 4 is done**   | Dokploy dashboard before it has a domain |

   Drop everything else. PostgreSQL, PgBouncer and Valkey publish no ports at all.

---

## 4. Set up Dokploy

1. Open `http://<VPS-IP>:3000` and create the **admin account** (strong, unique password).
2. **Profile → enable 2FA.**
3. Give the dashboard its own domain: Cloudflare DNS `A dokploy → <VPS-IP>`, then Dokploy →
   **Settings → Web Server → Domain**: `dokploy.studipod.com`, Let's Encrypt on.
4. Once `https://dokploy.studipod.com` works, **remove the port 3000 rule** from the Hostinger
   firewall.
5. **Settings → Git → GitHub**: install the Dokploy GitHub App and give it access to this
   repository only.
6. Create a **Project** called `StudiPod` (one environment per project or per stage:
   production now, staging later with its own values).

---

## 5. DNS in Cloudflare

Add `A` records pointing at the VPS IPv4:

| Name          | Proxy (first deploy) | Proxy (after step 10) |
| ------------- | -------------------- | --------------------- |
| `api`         | DNS only (grey)      | Proxied (orange)      |
| `app`         | DNS only (grey)      | Proxied (orange)      |
| `stuadminapp` | DNS only (grey)      | Proxied (orange)      |
| `dokploy`     | DNS only (grey)      | DNS only or proxied   |

Starting with **DNS only** lets Let's Encrypt issue the certificates directly; step 10 turns
the proxy on.

---

## 6. Deploy the backend (first)

The webapp and dashboard both call the API, so the backend goes first. Follow the steps in
order. The same steps serve both environments; only the values differ:

| Value              | Dev                                | Production                          |
| ------------------ | ---------------------------------- | ----------------------------------- |
| Dokploy name       | `studipod-backend-dev`             | `studipod-backend`                  |
| Git branch         | `dev`                              | `main`                              |
| API address        | `apidev.studipod.com`              | `api.studipod.com`                  |
| WebSocket address  | `wsdev.studipod.com`               | `ws.studipod.com`                   |
| Webapp address     | `appdev.studipod.com`              | `app.studipod.com`                  |
| Dashboard address  | `stuadminappdev.studipod.com`      | `stuadminapp.studipod.com`          |
| `APP_ENV`          | `staging`                          | `production`                        |
| `SWAGGER_ENABLED`  | `true` (API docs at `/api/docs`)   | `false`                             |
| Database user/name | `studipoddev` / `studipoddev`      | `studipod` / `studipod`             |
| R2 buckets         | `studipod-dev-private` / `-public` | `studipod-prod-private` / `-public` |
| Stripe             | test keys                          | live keys                           |

The examples below use **dev**. For production, swap in the right-hand column.

### Step 6.1: You do not create the database or Redis separately

The backend's compose file already contains everything it needs. Dokploy starts them all
when you deploy the backend:

| Service     | What it is                                                |
| ----------- | --------------------------------------------------------- |
| `postgres`  | PostgreSQL 18, the database                               |
| `pgbouncer` | Connection pooler in front of PostgreSQL                  |
| `valkey`    | Valkey 9, a drop-in replacement for Redis (same protocol) |
| `migrate`   | Creates and updates the tables, then stops                |
| `api`       | The StudiPod API                                          |

- The database and its user are created on the first start, from `POSTGRES_USER`,
  `POSTGRES_PASSWORD` and `POSTGRES_DB`.
- Data lives in Docker volumes (`postgres-data`, `valkey-data`), so redeploying never wipes it.
- None of them is reachable from the internet; only the API can talk to them.
- **Do not** also create a database under Dokploy → Create Service → Database. Nothing would
  use it.

### Step 6.2: DNS record

Cloudflare → your domain → **DNS → Add record**:

| Type | Name     | Content      | Proxy status              |
| ---- | -------- | ------------ | ------------------------- |
| A    | `apidev` | `<VPS IPv4>` | **DNS only** (grey cloud) |

Keep it grey for the first deploy so Let's Encrypt can issue the HTTPS certificate. Step 6.10
turns the proxy on.

### Step 6.3: Create the Compose service

Dokploy → **StudiPod** project → **Create Service → Compose**:

| Field        | Value                                                                     |
| ------------ | ------------------------------------------------------------------------- |
| Name         | `studipod-backend-dev`                                                    |
| Compose Type | Docker Compose                                                            |
| Provider     | GitHub                                                                    |
| Repository   | `studipod_fullstack_project`                                              |
| Branch       | `dev`                                                                     |
| Compose Path | `./studipod-backend/infrastructure/dokploy/docker-compose.production.yml` |
| Watch Paths  | `studipod-backend/**`                                                     |

There is **no build path** for the backend: the compose file builds from the
`studipod-backend` folder by itself (`context: ../..` counts back from the compose file).

### Step 6.4: Generate the passwords and secrets

These are long random strings you create once and paste into Dokploy. Nobody types them
again; the backend uses them on its own.

| Setting                    | What it protects                           |
| -------------------------- | ------------------------------------------ |
| `POSTGRES_PASSWORD`        | The database password                      |
| `REDIS_PASSWORD`           | The Valkey (Redis) password                |
| `JWT_ACCESS_SECRET`        | Signs candidates' short-lived login tokens |
| `JWT_REFRESH_SECRET`       | Signs candidates' "stay logged in" tokens  |
| `JWT_ADMIN_ACCESS_SECRET`  | The same as the first, for administrators  |
| `JWT_ADMIN_REFRESH_SECRET` | The same as the second, for administrators |
| `COOKIE_SECRET`            | Signs the login cookies                    |

**Generate all seven at once** in Git Bash (Windows: Start menu → "Git Bash") or on the VPS:

```bash
cd ~/Desktop/Work/studipod_fullstack_project/studipod-backend
./infrastructure/scripts/generate-secrets.sh
```

It prints seven lines such as `POSTGRES_PASSWORD=...`. The values never contain `@ : / #`,
so they are safe inside the connection addresses in step 6.6.

**Or one at a time** in PowerShell (run once per value; each run prints a new one):

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### Step 6.5: Collect the values from other services

| Settings                                                               | Where they come from                                                                                                                                                                                |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`                                | In `studipod-backend`: `pnpm exec web-push generate-vapid-keys`                                                                                                                                     |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Firebase console → Project settings → **Service accounts → Generate new private key**. From the downloaded JSON: `project_id`, `client_email`, `private_key`. Never commit the file.                |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                             | Google Cloud console → **APIs & Services → Credentials → Create credentials → OAuth client ID**, type **Web application**, authorised JavaScript origin = the webapp address. The secret is secret. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`            | Cloudflare → **R2**: create the two buckets; the Account ID is on the R2 overview; **Manage API tokens → Create API token** (Object Read & Write, only these buckets). The secret is shown once.    |
| `R2_PUBLIC_BASE_URL`                                                   | The public bucket → **Settings → Public access**: a custom domain (for example `cdndev.studipod.com`) or the r2.dev URL                                                                             |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`                 | cloud.livekit.io → your project → **Settings → Keys → Create key**                                                                                                                                  |
| `SMTP_PASSWORD`                                                        | hPanel → **Emails** → the `no-reply@studipod.com` mailbox → its password                                                                                                                            |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`                           | **Leave empty for now**: the backend has no payment code yet                                                                                                                                        |

`FIREBASE_PRIVATE_KEY` must be pasted on one line with each line break written as `\n` and no
quotes around it. This prints it in exactly that form (run it next to the JSON file):

```bash
node -e "console.log(JSON.stringify(require('./<file>.json').private_key).slice(1,-1))"
```

### Step 6.6: Fill in the Environment tab

Dokploy → `studipod-backend-dev` → **Environment**. Paste the whole block, then replace every
`<...>` **including the `<` and `>` themselves**: `<POSTGRES_PASSWORD>` becomes the password
alone, never `<the password>`. The only line that keeps angle brackets is `EMAIL_FROM`, where
they are part of the email format. Do not add quotes around values. Dokploy saves the block
as the `.env` file the compose file reads (it adds quotes there itself; that is normal).

```text
NODE_ENV=production
APP_ENV=staging
API_DOMAIN=apidev.studipod.com
WS_DOMAIN=wsdev.studipod.com
HOST=0.0.0.0
PORT=3000
WS_PORT=3001
API_PREFIX=api
API_VERSION=1
APP_PUBLIC_URL=https://apidev.studipod.com
WEBAPP_URL=https://appdev.studipod.com
ADMIN_DASHBOARD_URL=https://stuadminappdev.studipod.com
CORS_ALLOWED_ORIGINS=https://appdev.studipod.com,https://stuadminappdev.studipod.com
TRUST_PROXY_HOPS=1
LOG_LEVEL=info
SWAGGER_ENABLED=true

RATE_LIMIT_TTL_SECONDS=60
RATE_LIMIT_MAX=100
RATE_LIMIT_AUTH_MAX=10

ARGON2_MEMORY_KIB=19456
ARGON2_TIME_COST=2
ARGON2_PARALLELISM=1

POSTGRES_USER=studipoddev
POSTGRES_PASSWORD=<POSTGRES_PASSWORD>
POSTGRES_DB=studipoddev
DATABASE_URL=postgresql://studipoddev:<POSTGRES_PASSWORD>@studipod-pgbouncer:6432/studipoddev?schema=public
DIRECT_DATABASE_URL=postgresql://studipoddev:<POSTGRES_PASSWORD>@studipod-postgres:5432/studipoddev?schema=public
DATABASE_POOL_MAX=10
DATABASE_STATEMENT_TIMEOUT_MS=15000

REDIS_PASSWORD=<REDIS_PASSWORD>
REDIS_URL=redis://:<REDIS_PASSWORD>@studipod-valkey:6379/0
REDIS_KEY_PREFIX=studipod:
BULLMQ_PREFIX=studipod:queue

JWT_ISSUER=studipod-api
JWT_CANDIDATE_AUDIENCE=studipod-webapp
JWT_ACCESS_SECRET=<generated>
JWT_ACCESS_TTL=15m
JWT_REFRESH_SECRET=<generated>
JWT_REFRESH_TTL=30d
JWT_ADMIN_AUDIENCE=studipod-admin
JWT_ADMIN_ACCESS_SECRET=<generated>
JWT_ADMIN_ACCESS_TTL=10m
JWT_ADMIN_REFRESH_SECRET=<generated>
JWT_ADMIN_REFRESH_TTL=24h
COOKIE_SECRET=<generated>
ADMIN_EMAIL_DOMAIN=studipod.com
PASSWORD_BREACH_CHECK_ENABLED=true

R2_ACCOUNT_ID=<cloudflare-account-id>
R2_ACCESS_KEY_ID=<r2 access key id>
R2_SECRET_ACCESS_KEY=<r2 secret access key>
R2_ENDPOINT=
R2_PRIVATE_BUCKET=studipod-dev-private
R2_PUBLIC_BUCKET=studipod-dev-public
R2_PUBLIC_BASE_URL=https://<public bucket address>
STORAGE_SIGNED_URL_TTL_SECONDS=300
STORAGE_MAX_UPLOAD_BYTES=10485760

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

EMAIL_PROVIDER=smtp
EMAIL_FROM=Studipod <no-reply@studipod.com>
EMAIL_REPLY_TO=support@studipod.com
EMAIL_LOGO_URL=
EMAIL_SUPPORT_ADDRESS=support@studipod.com
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=no-reply@studipod.com
SMTP_PASSWORD=<mailbox password>
RESEND_API_KEY=
RESEND_WEBHOOK_SECRET=

LIVEKIT_URL=wss://<project>.livekit.cloud
LIVEKIT_API_KEY=<livekit api key>
LIVEKIT_API_SECRET=<livekit api secret>
LIVEKIT_TOKEN_TTL_SECONDS=3600

VAPID_PUBLIC_KEY=<generated>
VAPID_PRIVATE_KEY=<generated>
VAPID_SUBJECT=mailto:support@studipod.com

FIREBASE_PROJECT_ID=<project_id from the JSON>
FIREBASE_CLIENT_EMAIL=<client_email from the JSON>
FIREBASE_PRIVATE_KEY=<private_key from the JSON, one line with \n, no quotes>

GOOGLE_CLIENT_ID=<OAuth client ID>.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=<OAuth client secret>
```

**How the database and Redis addresses are built.** The password and names appear inside
the addresses, and they must match the settings above them exactly:

```text
postgresql://studipoddev:Xk29fLmQ@studipod-postgres:5432/studipoddev?schema=public
             └── user ──┘└─ pass ┘└───── host ─────┘└port┘└─ database ┘
```

| Part                                             | Must equal          | Change it?                                              |
| ------------------------------------------------ | ------------------- | ------------------------------------------------------- |
| user (`studipoddev`)                             | `POSTGRES_USER`     | Your choice                                             |
| password (`Xk29fLmQ` is only an example)         | `POSTGRES_PASSWORD` | Your generated one                                      |
| host (`studipod-postgres`, `studipod-pgbouncer`) | the compose file    | **No**: these are service names, not your database name |
| port (`5432` PostgreSQL, `6432` PgBouncer)       | the compose file    | **No**                                                  |
| database (`studipoddev`)                         | `POSTGRES_DB`       | Your choice                                             |

- `DATABASE_URL` (through PgBouncer, port 6432) is what the API uses; `DIRECT_DATABASE_URL`
  (port 5432) is what migrations use. Change **both** if you change the user, password or name.
- `REDIS_URL` has the password between `redis://:` and `@`, and it must equal `REDIS_PASSWORD`.
- The three host names are the same in every environment and never get `dev` added:
  `studipod-postgres:5432`, `studipod-pgbouncer:6432`, `studipod-valkey:6379`. Only the
  database user and name (`studipoddev`) differ between dev and production.
- PgBouncer builds its own connection from `POSTGRES_USER`, `POSTGRES_PASSWORD` and
  `POSTGRES_DB`; it needs nothing else.

**Other values to get right:**

- `APP_ENV` is required (`staging` or `production`); without it the API refuses to start.
- `WS_DOMAIN` is required even though the WebSocket gateway is still off: the compose file
  checks it when it loads. It needs no DNS record yet.
- `TRUST_PROXY_HOPS=1` while the DNS record is grey; `2` once Cloudflare proxies it (step 6.10).
- `EMAIL_FROM` must be the same mailbox as `SMTP_USER`.
- `R2_ENDPOINT` and `EMAIL_LOGO_URL` stay empty: they are worked out automatically.
- **Choose the database user, password and name before the first deploy.** PostgreSQL
  creates them only on its very first start. Changing them later has no effect unless the
  database volume is deleted (step 6.12), which erases the data.

### Step 6.7: Leave the Domains tab empty

The compose file already routes `API_DOMAIN` to the API (port 3000) with a Let's Encrypt
certificate. Adding `apidev.studipod.com` in Dokploy's **Domains** tab as well creates a
second route for the same address and the API answers 404.

The WebSocket gateway (`ws`) and the background worker are switched off (compose profiles
`realtime` and `workers`) until those processes exist in the backend.

### Step 6.8: Deploy

Press **Deploy** and watch the log. Dokploy does the rest in this order:

1. Builds the backend image from `studipod-backend/Dockerfile`.
2. Starts `postgres`, `pgbouncer` and `valkey`. On the first run PostgreSQL creates the user
   and database.
3. Runs `migrate` (`prisma migrate deploy`): creates every table and loads the exam
   catalogue, then exits.
4. Starts `api`, only if `migrate` succeeded.

### Step 6.9: Check that it works

```bash
curl https://apidev.studipod.com/api/v1/health/live    # 200: the API is running
curl https://apidev.studipod.com/api/v1/health/ready   # 200: database and Valkey reachable
```

- In Dokploy → `studipod-backend-dev` → **Logs**: `api`, `postgres` and `valkey` show
  **healthy**, and `migrate` shows **exited (0)**.
- On dev, the API docs open at `https://apidev.studipod.com/api/docs`.

**The first administrator** is created after the admin dashboard is deployed, because the
set-up email links to it: see step 8.8.

### Step 6.10: Turn on Cloudflare

Only after step 6.9 passes:

1. Cloudflare → **SSL/TLS → Full (strict)**.
2. DNS → switch `apidev` to **Proxied** (orange cloud).
3. Dokploy → Environment → `TRUST_PROXY_HOPS=2` → **Redeploy**.
4. Run the two `curl` checks again.

### Step 6.11: Updating and rolling back

- **Update**: push to the branch (`dev` or `main`). With auto-deploy on, only changes under
  `studipod-backend/**` redeploy the backend. New migrations run automatically before the new
  API starts.
- **Roll back**: Dokploy → the service → **Deployments** → redeploy the previous successful
  one. Migrations stay compatible with the previous release, so the database never needs
  rolling back.
- **Never change `POSTGRES_PASSWORD`** after the first deploy without also changing it inside
  PostgreSQL: the database keeps the password it was created with.

### Step 6.12: Starting the dev database from scratch

Only for dev, only when you accept losing all its data (for example, to change the database
user or name after a first deploy):

1. Dokploy → `studipod-backend-dev` → **Stop**.
2. Delete the database volume: Dokploy → **Advanced → Volumes**, or over SSH
   `docker volume ls | grep postgres-data` then `docker volume rm <that volume>`.
3. **Deploy** again: PostgreSQL starts empty with the current settings and the migrations
   rebuild every table.

### Step 6.13: If something fails

| What you see                             | Fix                                                                                                                                                                  |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deploy stops: `WS_DOMAIN is required`    | Add `WS_DOMAIN` (step 6.6).                                                                                                                                          |
| `APP_ENV must be one of …`               | Set `APP_ENV=staging` or `production`.                                                                                                                               |
| `migrate` fails and the API never starts | Read the `migrate` log. Usually the user, password or name in `DIRECT_DATABASE_URL` does not match the `POSTGRES_*` settings.                                        |
| `P1000: Authentication failed`           | The password in `DIRECT_DATABASE_URL` differs from `POSTGRES_PASSWORD` (often a `<` `>` left around it), or `POSTGRES_*` changed after the first deploy (step 6.12). |
| `[Valkey] Connection lost (EAI_AGAIN)`   | The host in `REDIS_URL` is wrong: it must be exactly `studipod-valkey:6379`.                                                                                         |
| `/health/ready` returns 503              | The user, password or host in `DATABASE_URL` or `REDIS_URL` is wrong.                                                                                                |
| Database login refused after renaming    | PostgreSQL kept the first user and name: see step 6.12.                                                                                                              |
| 404 on the API address                   | The address was also added in the Domains tab: remove it there (step 6.7).                                                                                           |
| No HTTPS certificate                     | DNS proxied before the first certificate, or port 80 closed in the Hostinger firewall.                                                                               |
| Google sign-in refused                   | `FIREBASE_PRIVATE_KEY` pasted wrongly (step 6.5), or Firebase account linking (step 9).                                                                              |
| Build killed, out of memory              | Add swap on the VPS (step 3).                                                                                                                                        |
| No email arrives                         | `SMTP_PASSWORD` wrong, or `EMAIL_FROM` is not the `SMTP_USER` mailbox.                                                                                               |

---

## 7. Deploy the candidate webapp

Deploy the webapp once the backend's health checks pass (step 6.9). The same steps serve both
environments; only the values differ:

| Value             | Dev                                  | Production                        |
| ----------------- | ------------------------------------ | --------------------------------- |
| Dokploy name      | `studipod-webapp-dev`                | `studipod-webapp`                 |
| Git branch        | `dev`                                | `main`                            |
| Webapp address    | `appdev.studipod.com`                | `app.studipod.com`                |
| API it calls      | `https://apidev.studipod.com/api/v1` | `https://api.studipod.com/api/v1` |
| WebSocket address | `wss://wsdev.studipod.com`           | `wss://ws.studipod.com`           |
| Firebase project  | the dev project                      | the production project            |
| Container port    | `3100`                               | `3100`                            |

The examples below use **dev**. For production, swap in the right-hand column.

The webapp is a single container. It has no database, no Redis and no secrets of its own;
everything it knows about the user comes from the API.

### Step 7.1: DNS record

Cloudflare → your domain → **DNS → Add record**:

| Type | Name     | Content      | Proxy status              |
| ---- | -------- | ------------ | ------------------------- |
| A    | `appdev` | `<VPS IPv4>` | **DNS only** (grey cloud) |

Keep it grey until the first deploy has its certificate (step 7.9).

### Step 7.2: Create the Application

Dokploy → **StudiPod** project → **Create Service → Application** (not Compose):

| Field               | Value                        |
| ------------------- | ---------------------------- |
| Name                | `studipod-webapp-dev`        |
| Provider            | GitHub                       |
| Repository          | `studipod_fullstack_project` |
| Branch              | `dev`                        |
| Build Path          | `/studipod-webapp`           |
| Build Type          | **Dockerfile**               |
| Docker File         | `Dockerfile`                 |
| Docker Context Path | `studipod-webapp`            |
| Docker Build Stage  | `runtime`                    |
| Watch Paths         | `studipod-webapp/**`         |

The Docker File is found inside the Build Path, but the **Docker Context Path is counted from
the top of the repository**. It must name the app folder: with `.` Docker receives the whole
repository and stops with `"/pnpm-workspace.yaml": not found`.

### Step 7.3: Build-time arguments

Dokploy → `studipod-webapp-dev` → **Environment → Build-time Arguments** (called **Build
Args** in some Dokploy versions). Paste this block, then put the real value in place of each
`<...>`, **removing the `<` and `>` as well**:

```text
NEXT_PUBLIC_APP_URL=https://appdev.studipod.com
NEXT_PUBLIC_API_URL=https://apidev.studipod.com/api/v1
NEXT_PUBLIC_WS_URL=wss://wsdev.studipod.com
NEXT_PUBLIC_LIVEKIT_URL=<the same value as the backend's LIVEKIT_URL>
NEXT_PUBLIC_GOOGLE_CLIENT_ID=<the same value as the backend's GOOGLE_CLIENT_ID>
NEXT_PUBLIC_FIREBASE_API_KEY=<apiKey>
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=<authDomain>
NEXT_PUBLIC_FIREBASE_PROJECT_ID=<projectId>
NEXT_PUBLIC_FIREBASE_APP_ID=<appId>
```

`NEXT_PUBLIC_GOOGLE_CLIENT_ID` (Google sign-in) is the client ID only, never the client
secret. Add `https://appdev.studipod.com` to that client's **Authorised JavaScript origins**,
otherwise Google refuses the pop-up.

Where the Firebase values (Apple sign-in) come from: Firebase console → **Project settings →
General → Your apps** → the web app → **SDK setup and configuration → Config**. Copy `apiKey`,
`authDomain`, `projectId` and `appId`. Use the **same Firebase project** as the backend's
`FIREBASE_PROJECT_ID`, otherwise every Apple sign-in is refused.

Rules for these values:

- They are written into the JavaScript the browser downloads, so anyone can read them. That
  is fine for these (they identify the project, they are not secrets), but **never put a
  secret in a `NEXT_PUBLIC_` value**.
- They are fixed when the image is built. After changing one, press **Deploy** again; a
  restart is not enough.
- Never set `NEXT_PUBLIC_AUTH_MOCK` on a server.
- No trailing `/` at the end of any address.

### Step 7.4: Environment variables (runtime)

Dokploy → `studipod-webapp-dev` → **Environment** (the normal environment box, not the
build arguments):

```text
PORT=3100
HOSTNAME=0.0.0.0
NEXT_TELEMETRY_DISABLED=1
```

Do not copy any backend setting here. The webapp needs none of them.

### Step 7.5: Domain

Dokploy → `studipod-webapp-dev` → **Domains → Add Domain**:

| Field          | Value                 |
| -------------- | --------------------- |
| Host           | `appdev.studipod.com` |
| Path           | `/`                   |
| Container Port | `3100`                |
| HTTPS          | On                    |
| Certificate    | Let's Encrypt         |

Unlike the backend, the webapp **does** need its domain added here: it has no routing rules of
its own.

### Step 7.6: Tell the backend about the webapp

The API only answers browsers whose address it knows. In Dokploy → `studipod-backend-dev` →
**Environment**, check these two lines:

```text
WEBAPP_URL=https://appdev.studipod.com
CORS_ALLOWED_ORIGINS=https://appdev.studipod.com,https://stuadminappdev.studipod.com
```

- Exact addresses: `https://`, no trailing `/`, separated by a comma with no spaces.
- `WEBAPP_URL` is used for the links in emails (verify email, reset password).
- If you changed either line, **Save** and **Deploy** the backend.

### Step 7.7: Firebase

In the Firebase console of the project from step 7.3:

1. **Authentication → Settings → Authorized domains → Add domain**: `appdev.studipod.com`.
2. **Authentication → Settings → User account linking**: **Link accounts that use the same
   email** (see step 9).

### Step 7.8: Deploy

Press **Deploy** and watch the log: `pnpm install --frozen-lockfile`, then `next build`, then
the image is exported. The first build takes a few minutes. If it is killed for lack of
memory, add swap (step 3) and deploy again.

### Step 7.9: Check that it works

```bash
curl https://appdev.studipod.com/api/health    # 200 {"status":"ok"}
```

Then in a browser:

1. `https://appdev.studipod.com` shows the splash screen, then Log in.
2. **Sign up** with a real address: the verification email arrives and its link opens
   `appdev.studipod.com`.
3. **Continue with Google** works (needs steps 7.3 and 7.7).
4. DevTools (F12) → **Console** shows no CORS errors. If it does, fix step 7.6.

Then turn on Cloudflare: DNS → switch `appdev` to **Proxied** (orange cloud). Nothing changes
in the webapp itself. Cache rules: see
[`studipod-webapp/infrastructure/cloudflare/README.md`](studipod-webapp/infrastructure/cloudflare/README.md);
`/sw.js` must never be cached.

### Step 7.10: If something fails

| What you see                                                                              | Fix                                                                                                     |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Build fails: `Dockerfile not found`                                                       | Build Path must be `/studipod-webapp` and Docker File `Dockerfile` (step 7.2).                          |
| Build fails: `"/pnpm-workspace.yaml": not found`                                          | Docker Context Path must be `studipod-webapp`, not `.` (step 7.2).                                      |
| Build fails: `Invalid public environment configuration: NEXT_PUBLIC_…` (or `Invalid URL`) | That build argument is empty or missing: add it under Build-time Arguments (step 7.3) and Deploy again. |
| 404 or "Bad Gateway" on the address                                                       | Domain missing, or container port not `3100` (step 7.5).                                                |
| Pages load but every action fails, CORS errors                                            | `CORS_ALLOWED_ORIGINS` on the backend lacks the exact webapp address (step 7.6).                        |
| The app calls `localhost` or the wrong API                                                | `NEXT_PUBLIC_API_URL` wrong or missing: fix the build argument and **Deploy** (not restart).            |
| "Google and Apple sign-in are not set up"                                                 | The `NEXT_PUBLIC_FIREBASE_*` build arguments are empty (step 7.3).                                      |
| Google: "auth/unauthorized-domain"                                                        | Add the address to Firebase's authorised domains (step 7.7).                                            |
| Google: "didn't share your email address"                                                 | Firebase account linking (step 7.7).                                                                    |
| Email links open the wrong site                                                           | Backend `WEBAPP_URL` (step 7.6).                                                                        |

---

## 8. Deploy the admin dashboard

The dashboard is deployed the same way as the webapp. The differences are the folder, the
port (`3000`), its build arguments and the first administrator.

| Value             | Dev                                  | Production                        |
| ----------------- | ------------------------------------ | --------------------------------- |
| Dokploy name      | `studipod-admin-dev`                 | `studipod-admin`                  |
| Git branch        | `dev`                                | `main`                            |
| Dashboard address | `stuadminappdev.studipod.com`        | `stuadminapp.studipod.com`        |
| API it calls      | `https://apidev.studipod.com/api/v1` | `https://api.studipod.com/api/v1` |
| Webapp address    | `https://appdev.studipod.com`        | `https://app.studipod.com`        |
| Container port    | `3000`                               | `3000`                            |

### Step 8.1: DNS record

Cloudflare → **DNS → Add record**:

| Type | Name             | Content      | Proxy status              |
| ---- | ---------------- | ------------ | ------------------------- |
| A    | `stuadminappdev` | `<VPS IPv4>` | **DNS only** (grey cloud) |

### Step 8.2: Create the Application

Dokploy → **StudiPod** → **Create Service → Application**:

| Field               | Value                         |
| ------------------- | ----------------------------- |
| Name                | `studipod-admin-dev`          |
| Provider            | GitHub                        |
| Repository          | `studipod_fullstack_project`  |
| Branch              | `dev`                         |
| Build Path          | `/studipod-admin-dashboard`   |
| Build Type          | **Dockerfile**                |
| Docker File         | `Dockerfile`                  |
| Docker Context Path | `studipod-admin-dashboard`    |
| Docker Build Stage  | `runtime`                     |
| Watch Paths         | `studipod-admin-dashboard/**` |

### Step 8.3: Build-time arguments

Dokploy → `studipod-admin-dev` → **Environment → Build-time Arguments**:

```text
NEXT_PUBLIC_APP_URL=https://stuadminappdev.studipod.com
NEXT_PUBLIC_API_URL=https://apidev.studipod.com/api/v1
NEXT_PUBLIC_WS_URL=wss://wsdev.studipod.com
NEXT_PUBLIC_WEBAPP_URL=https://appdev.studipod.com
NEXT_PUBLIC_ADMIN_SUPPORT_EMAIL=support@studipod.com
NEXT_PUBLIC_ADMIN_HELP_URL=
```

- `NEXT_PUBLIC_ADMIN_SUPPORT_EMAIL` is the address staff are pointed to when they need help.
  `NEXT_PUBLIC_ADMIN_HELP_URL` may stay empty.
- The same rules as the webapp apply: public values only, **Deploy** after any change, no
  trailing `/`, and never `NEXT_PUBLIC_AUTH_MOCK` on a server.

### Step 8.4: Environment variables (runtime)

```text
PORT=3000
HOSTNAME=0.0.0.0
NEXT_TELEMETRY_DISABLED=1
```

### Step 8.5: Domain

Dokploy → `studipod-admin-dev` → **Domains → Add Domain**: host
`stuadminappdev.studipod.com`, path `/`, container port **`3000`**, HTTPS on, Let's Encrypt.

### Step 8.6: Tell the backend about the dashboard

Dokploy → `studipod-backend-dev` → **Environment**:

```text
ADMIN_DASHBOARD_URL=https://stuadminappdev.studipod.com
CORS_ALLOWED_ORIGINS=https://appdev.studipod.com,https://stuadminappdev.studipod.com
ADMIN_EMAIL_DOMAIN=studipod.com
```

- `ADMIN_DASHBOARD_URL` is where the "set your password" and "reset your password" links in
  admin emails point. If it is wrong, the first administrator cannot finish setting up.
- `ADMIN_EMAIL_DOMAIN`: only addresses ending in `@studipod.com` can be administrators.
- **Save** and **Deploy** the backend if you changed anything.

### Step 8.7: Deploy and check

Press **Deploy** on `studipod-admin-dev`, then:

```bash
curl https://stuadminappdev.studipod.com/api/health    # 200
```

`https://stuadminappdev.studipod.com` should open the sign-in page with no CORS errors in the
browser console.

### Step 8.8: Create the first super admin

The first administrator is created from the server, because nobody can sign in yet to invite
them. Do it after steps 8.6 and 8.7, so the email link points to a working dashboard.

**1. Open a terminal on the VPS** (hPanel → VPS → **Browser terminal**, or `ssh root@<VPS IP>`
from PowerShell).

**2. Find the API container's name:**

```bash
docker ps --format '{{.Names}}' | grep -- '-api-1'
```

It prints something like `studipod-dev-studipodbackend-6hg8r6-api-1`. If dev and production
run on the same server, pick the one for this environment.

**3. Run the command** with that name and your own email and name:

```bash
docker exec studipod-dev-studipodbackend-6hg8r6-api-1 \
  node dist/cli/create-administrator.js \
  --email you@studipod.com \
  --first-name Jane \
  --last-name Doe
```

The role defaults to **super-admin** (every permission). Success prints:

```text
Created you@studipod.com with role super-admin. A setup link was emailed.
```

| Message                                     | Meaning                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------- |
| `--email must be an address on @…`          | The address does not end in `ADMIN_EMAIL_DOMAIN`.                            |
| `An administrator with … already exists`    | Already created: use **Forgot password** on the sign-in page for a new link. |
| `--first-name and --last-name are required` | Add both names (up to 100 characters each).                                  |

**4. Set the password.** Open the email (check spam the first time) and click the link
within **72 hours**. It opens the dashboard; choose a password. If the link has expired,
**Forgot password** on the sign-in page sends a fresh setup link.

**5. Sign in** at `https://stuadminappdev.studipod.com`. Every sign-in also sends a one-time
code to the same mailbox, so keep it open.

To add more administrators later, run the same command with their details.

### Step 8.9: Cloudflare

DNS → switch `stuadminappdev` to **Proxied**. Consider putting the dashboard behind
**Cloudflare Access** so only staff can even see the sign-in page
([guide](studipod-admin-dashboard/infrastructure/cloudflare/README.md)).

### Step 8.10: If something fails

| What you see                                     | Fix                                                                                    |
| ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Build fails: `"/pnpm-workspace.yaml": not found` | Docker Context Path must be `studipod-admin-dashboard`, not `.` (step 8.2).            |
| 404 or "Bad Gateway"                             | Domain missing, or container port not `3000` (step 8.5).                               |
| Sign-in fails with CORS errors in the console    | The dashboard address is missing from the backend's `CORS_ALLOWED_ORIGINS` (step 8.6). |
| The setup link opens the wrong site              | Backend `ADMIN_DASHBOARD_URL` (step 8.6), then send a new link with Forgot password.   |
| No setup email                                   | Backend SMTP settings (step 6.6); the backend log shows `SMTP ready` when they work.   |
| No sign-in code email                            | Same as above.                                                                         |
| `docker exec` says "No such container"           | The API is not running: check the backend in Dokploy first.                            |

---

## 9. Firebase (Google / Apple sign-in)

In the Firebase console of the production project:

1. **Authentication → Settings → Authorized domains**: add `app.studipod.com`.
2. **Authentication → Settings → User account linking**: **Link accounts that use the same
   email**. With "multiple accounts per provider" Firebase sends no email and every Google
   sign-in is refused.
3. **Sign-in method**: Google enabled. Apple needs its own set-up (Apple Developer service ID
   and key) before its button works.

---

## 10. Turn on Cloudflare in front

1. Cloudflare → **SSL/TLS → Full (strict)**.
2. Switch `api`, `app` and `stuadminapp` to **Proxied** (orange cloud).
3. Change the backend's `TRUST_PROXY_HOPS` to `2` and redeploy it.
4. Certificate renewals: Traefik renews Let's Encrypt certificates over port 80. Keep
   `/.well-known/acme-challenge/*` reachable over plain HTTP (no "Always Use HTTPS" redirect
   for that path), **or** switch to a **Cloudflare Origin Certificate** (15 years, no renewals)
   added in Dokploy and selected on each domain.
5. Optional hardening: limit ports 80/443 in the Hostinger firewall to
   [Cloudflare's IP ranges](https://www.cloudflare.com/ips/) so nobody bypasses Cloudflare.
   Do this only after step 4 above is settled.
6. Cache rules for the webapp and dashboard: see each app's `infrastructure/cloudflare/README.md`
   (`/sw.js` must never be cached).

---

## 11. Backups

- **PostgreSQL**: daily encrypted dump to a separate R2 bucket, using
  [`backup-postgres.sh`](studipod-backend/infrastructure/backups/README.md) on a cron job.
  Run a test restore once a month.
- **VPS**: hPanel → VPS → **Snapshots & Backups**, weekly.
- Valkey holds only caches and queues; it needs no backup.

---

## 12. Updating, rolling back, logs

- **Update**: merge to `main`. With auto-deploy on, only the app whose folder changed rebuilds
  (watch paths). Otherwise press **Deploy** on that app.
- **Database changes** ship as Prisma migrations and run automatically before the API starts.
  They must stay compatible with the previous release so a rollback never needs a database
  rollback.
- **Rollback**: Dokploy → the app → **Deployments** → redeploy the previous successful one.
- **Logs**: Dokploy → the app → **Logs** (choose the container: `api`, `migrate`, …).
- **Changing a `NEXT_PUBLIC_` value** means redeploying that app; a restart is not enough.

---

## 13. Troubleshooting

| Symptom                                              | Likely cause and fix                                                                                                   |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Build killed / "JavaScript heap out of memory"       | Not enough RAM: add swap (step 3), deploy one app at a time, or move to a bigger plan.                                 |
| API never starts                                     | `migrate` failed: read its log (wrong `DIRECT_DATABASE_URL` or password mismatch with `POSTGRES_PASSWORD`).            |
| `ready` returns 503                                  | `DATABASE_URL` / `REDIS_URL` hostnames or passwords wrong (`studipod-pgbouncer`, `studipod-valkey`).                   |
| Browser shows CORS errors                            | The app's exact origin is missing from `CORS_ALLOWED_ORIGINS`; fix and redeploy the backend.                           |
| "Google and Apple sign-in are not set up"            | The webapp was built without the `NEXT_PUBLIC_FIREBASE_*` build arguments: add them and redeploy.                      |
| "Google sign-in didn't go through" (no email shared) | Firebase account linking is set to multiple accounts per provider: see step 9.                                         |
| Too many redirects / 525 / 526 from Cloudflare       | SSL mode is not Full (strict), or the domain has no valid certificate yet: step 10.                                    |
| Certificate not issued                               | DNS not pointing at the VPS yet, record proxied before the first certificate, or port 80 closed.                       |
| 404 from Traefik on the API host                     | The API domain was also added in Dokploy's Domains tab (duplicate router): remove it there, the compose labels own it. |

---

## 14. Go-live checklist

- [ ] Dokploy reachable only at `https://dokploy.studipod.com`, 2FA on, port 3000 closed
- [ ] SSH: keys only, no root login; Hostinger firewall allows only 22 (your IPs), 80, 443
- [ ] Backend: `/api/v1/health/live` and `/api/v1/health/ready` return 200; Swagger off
- [ ] First administrator created and able to log in to the dashboard
- [ ] Webapp: sign up, verify email, log in, Google sign-in, splash → Home
- [ ] No CORS errors in the browser console on either app
- [ ] Cloudflare proxied, SSL Full (strict), `TRUST_PROXY_HOPS=2`
- [ ] Firebase: production domain authorised, accounts linked by email
- [ ] Daily database backup runs and one restore has been tested
- [ ] All secrets are unique to production and exist only in Dokploy
