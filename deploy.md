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

The webapp and dashboard both call the API, so the backend goes first.

### 6.1 Create the Compose application

Dokploy → StudiPod → **Create Service → Compose**:

| Setting      | Value                                                                     |
| ------------ | ------------------------------------------------------------------------- |
| Name         | `studipod-backend`                                                        |
| Provider     | GitHub, this repository, branch `main`                                    |
| Compose path | `./studipod-backend/infrastructure/dokploy/docker-compose.production.yml` |
| Watch paths  | `studipod-backend/**`                                                     |

### 6.2 Environment variables

On your own computer, generate fresh secrets (never reuse development values):

```bash
cd studipod-backend
./infrastructure/scripts/generate-secrets.sh
```

Then fill **Environment** in Dokploy with every key from
[`studipod-backend/.env.production.example`](studipod-backend/.env.production.example),
replacing each `<...>`. Dokploy writes them to the `.env` file the compose file reads.
Values to get right:

```text
API_DOMAIN=api.studipod.com
WS_DOMAIN=ws.studipod.com
APP_PUBLIC_URL=https://api.studipod.com
WEBAPP_URL=https://app.studipod.com
ADMIN_DASHBOARD_URL=https://stuadminapp.studipod.com
CORS_ALLOWED_ORIGINS=https://app.studipod.com,https://stuadminapp.studipod.com
TRUST_PROXY_HOPS=2
SWAGGER_ENABLED=false

POSTGRES_USER=studipod
POSTGRES_DB=studipod
POSTGRES_PASSWORD=<generated>
DATABASE_URL=postgresql://studipod:<same password>@studipod-pgbouncer:6432/studipod?schema=public
DIRECT_DATABASE_URL=postgresql://studipod:<same password>@studipod-postgres:5432/studipod?schema=public
REDIS_PASSWORD=<generated>
REDIS_URL=redis://:<same password>@studipod-valkey:6379/0
```

- `TRUST_PROXY_HOPS=2` assumes Cloudflare **and** Traefik in front. Use `1` while Cloudflare
  is still DNS only, and change it to `2` in step 10.
- **Firebase service account** (from the JSON key you downloaded, never committed):
  `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` pasted **on one
  line** with each line break written as `\n`, exactly as it appears in the JSON file, without
  surrounding quotes.
- A password containing `@`, `:`, `/` or `#` must be URL-encoded inside `DATABASE_URL`,
  `DIRECT_DATABASE_URL` and `REDIS_URL`. The generator script avoids those characters.

### 6.3 Domains

The compose file already carries the Traefik labels for `API_DOMAIN`, so **do not add the
API domain again in Dokploy's Domains tab** (two routers for one host conflict). The
WebSocket gateway (`ws.`) and the worker are switched off (compose profiles `realtime` and
`workers`) until those processes exist in the backend.

### 6.4 Deploy and verify

1. Press **Deploy** and follow the log. The order is automatic:
   PostgreSQL → `migrate` runs `prisma migrate deploy` and exits → `api` starts.
2. Check:

   ```bash
   curl https://api.studipod.com/api/v1/health/live    # 200: the API process is up
   curl https://api.studipod.com/api/v1/health/ready   # 200: database and Valkey reachable
   ```

3. If `migrate` fails, the API does not start: read the `migrate` log first.

### 6.5 Create the first administrator

Dokploy → `studipod-backend` → **Logs/Terminal** on the `api` container (or
`docker exec -it <api container> sh` over SSH), then:

```bash
node dist/cli/create-administrator.js --email jane.doe@studipod.com --first-name Jane --last-name Doe
```

The email must be on `ADMIN_EMAIL_DOMAIN`. They receive a one-time link to set their
password (SMTP must work). The role defaults to `super-admin`.

---

## 7. Deploy the candidate webapp

Dokploy → StudiPod → **Create Service → Application**:

| Setting             | Value                                  |
| ------------------- | -------------------------------------- |
| Provider            | GitHub, this repository, branch `main` |
| Build Path          | `/studipod-webapp`                     |
| Build Type          | **Dockerfile**                         |
| Docker File         | `Dockerfile`                           |
| Docker Context Path | `.`                                    |
| Docker Build Stage  | `runtime`                              |
| Watch Paths         | `studipod-webapp/**`                   |

The Docker File and Context Path are relative to the Build Path, so the image is built from
the `studipod-webapp` folder exactly as `docker build studipod-webapp` would.

**Build-time arguments** (public; they are baked into the browser bundle, so change means
rebuild):

```text
NEXT_PUBLIC_APP_URL=https://app.studipod.com
NEXT_PUBLIC_API_URL=https://api.studipod.com/api/v1
NEXT_PUBLIC_WS_URL=wss://ws.studipod.com
NEXT_PUBLIC_LIVEKIT_URL=wss://<project>.livekit.cloud
NEXT_PUBLIC_FIREBASE_API_KEY=<Firebase web app API key>
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=<project>.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=<project>
NEXT_PUBLIC_FIREBASE_APP_ID=<Firebase web app ID>
```

Never set `NEXT_PUBLIC_AUTH_MOCK` in production, and never put a secret in a
`NEXT_PUBLIC_` value.

**Environment** (runtime):

```text
PORT=3100
HOSTNAME=0.0.0.0
NEXT_TELEMETRY_DISABLED=1
```

**Domains**: host `app.studipod.com`, container port **3100**, HTTPS on, Let's Encrypt.

Deploy, then check `https://app.studipod.com/api/health` returns `200` and the splash screen
leads to Log in.

---

## 8. Deploy the admin dashboard

Same as the webapp, with:

| Setting             | Value                         |
| ------------------- | ----------------------------- |
| Build Path          | `/studipod-admin-dashboard`   |
| Docker File         | `Dockerfile`                  |
| Docker Context Path | `.`                           |
| Docker Build Stage  | `runtime`                     |
| Watch Paths         | `studipod-admin-dashboard/**` |

**Build-time arguments**:

```text
NEXT_PUBLIC_APP_URL=https://stuadminapp.studipod.com
NEXT_PUBLIC_API_URL=https://api.studipod.com/api/v1
NEXT_PUBLIC_WS_URL=wss://ws.studipod.com
NEXT_PUBLIC_WEBAPP_URL=https://app.studipod.com
NEXT_PUBLIC_ADMIN_SUPPORT_EMAIL=<support address>
NEXT_PUBLIC_ADMIN_HELP_URL=<help page, optional>
```

**Environment**: `PORT=3000`, `HOSTNAME=0.0.0.0`, `NEXT_TELEMETRY_DISABLED=1`.

**Domains**: host `stuadminapp.studipod.com`, container port **3000**, HTTPS on.

Deploy, check `https://stuadminapp.studipod.com/api/health`, then log in with the
administrator from step 6.5. Consider putting the dashboard behind **Cloudflare Access** so
only staff can reach it ([guide](studipod-admin-dashboard/infrastructure/cloudflare/README.md)).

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
