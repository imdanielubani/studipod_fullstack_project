# Third-party integrations plan

Each integration gets a thin wrapper in `src/integrations/<vendor>/` exposing only the operations Studipod needs. Feature modules depend on the wrapper, never on the vendor SDK, which keeps vendor code mockable in tests and replaceable.

> **Status:** SDKs are installed and configuration namespaces exist. No wrapper is implemented.

| Integration                      | Package(s)                                                     | Config namespace | Used by                                              |
| -------------------------------- | -------------------------------------------------------------- | ---------------- | ---------------------------------------------------- |
| LiveKit Cloud                    | `livekit-server-sdk`                                           | `video`          | `video-sessions`                                     |
| Cloudflare R2                    | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `sharp` | `storage`        | `file-storage`, `profiles`, `resources`, `messaging` |
| Stripe                           | `stripe`                                                       | `payment`        | `subscriptions`, `payments`                          |
| Resend                           | `resend`                                                       | `email`          | `email` (via the `email` queue)                      |
| Web Push                         | `web-push`                                                     | `push`           | `push-notifications`                                 |
| Firebase (FCM)                   | `firebase-admin`                                               | `push`           | `push-notifications`                                 |
| Google sign-in                   | `google-auth-library`                                          | `auth`           | `gateway/candidate-auth`                             |
| Google Calendar, Microsoft Graph | `fetch` (no SDK)                                               | `calendar`       | `calendar` (via the `calendar` queue)                |

## LiveKit Cloud (video)

- LiveKit Cloud hosts all media servers. Nothing video-related runs on the Hostinger VPS.
- Flow: a candidate opens a confirmed booking → API checks they are a participant and the session window is open → API creates or reuses a room named after the session → API returns a short-lived access token (`LIVEKIT_TOKEN_TTL_SECONDS`) with grants limited to that room → the client connects to LiveKit directly.
- LiveKit webhooks (`room_started`, `participant_joined`, `room_finished`) are verified with the API key/secret and update `video_sessions` (attendance, duration). Processing is queued.
- Recording is off by default. If added, it requires explicit consent from all participants and a retention policy.

## Cloudflare R2 (files)

- Buckets per environment: private (attachments, uploads) and public (avatars, public resources behind `cdn.<domain>`).
- Uploads: the client asks the API for a presigned `PUT` URL (content type and size validated, expiry `STORAGE_SIGNED_URL_TTL_SECONDS`) → uploads directly to R2 → notifies the API → a `media` job verifies the object, re-encodes images with Sharp (strips metadata, generates sizes) and marks the file ready.
- Downloads from the private bucket always use presigned `GET` URLs after an authorisation check.

### Feed videos straight to R2

Feed videos can skip the API on the way in, which is much faster for large files:

1. `POST /v1/feed/uploads/direct` with `{ contentType, sizeBytes, fileName? }` (MP4 or MOV, up to 100 MB). The API checks the candidate can post, then returns a presigned `PUT` URL for a new key `feed/<userId>/<uuid>.<ext>` in the private bucket. The content type and exact size are signed into the URL (15 minutes), so R2 refuses any other. The URL holds no credentials.
2. The browser `PUT`s the file to that URL with `Content-Type: <contentType>` and shows real progress.
3. `POST /v1/feed/uploads/direct/:id/complete` (optionally with the cover still as multipart `poster`). The API checks the object with `HeadObject` (size and type as declared) and runs the same video checks as `POST /v1/feed/uploads` by reading only the first 64 KB and the start of the `moov` box with ranged `GET`s, wherever it sits in the file; the video is never downloaded. A file that fails is deleted. The answer is the same upload record the multipart route returns.

Unfinished direct uploads are deleted with their object after two hours, the next time the candidate uploads; a candidate can have at most 10 open at once. If getting the URL or the `PUT` fails (for example CORS isn't set yet), the webapp falls back to `POST /v1/feed/uploads`.

Presigned PUTs are signed by a separate S3 client with `requestChecksumCalculation: 'WHEN_REQUIRED'`: by default the SDK adds a checksum of the empty body to the URL, and R2 then refuses the real file.

**CORS (once per bucket).** A browser `PUT` to R2 needs a CORS rule on the private bucket. `pnpm r2:cors` adds one allowing `PUT` with `Content-Type` from `https://appdev.studipod.com`, `https://app.studipod.com` and `http://localhost:3100` (change them with repeated `--origin <url>`), keeping any other rules. It uses the `R2_*` settings from `.env` or the shell:

```bash
pnpm build
pnpm r2:cors --dry-run   # prints the rules it would save
pnpm r2:cors             # saves them (PutBucketCors)
```

The R2 API token needs Admin Read & Write on the bucket for `PutBucketCors`. The same rule can be added by hand in the Cloudflare dashboard (R2, the bucket, Settings, CORS policy).

- Object keys are random (UUIDv7) and never contain user-supplied file names.

## Stripe (subscriptions)

- Stripe is the system of record for billing. Studipod mirrors plan and subscription state from webhooks for entitlement checks.
- Checkout via Stripe Checkout; self-service changes via the Stripe customer portal. Card data never reaches Studipod.
- Webhooks: `checkout.session.completed`, `customer.subscription.*`, `invoice.paid`, `invoice.payment_failed`. Verified with `STRIPE_WEBHOOK_SECRET`, deduplicated by event ID in `stripe_events`, processed in the `payments` queue.
- The Stripe API version is pinned in the wrapper so SDK upgrades are deliberate.

## Email: Hostinger SMTP (current) or Resend

`EmailService` sends through one provider, chosen by `EMAIL_PROVIDER` (see [environment variables](../deployment/environment-variables.md)).

**Hostinger SMTP** (`EMAIL_PROVIDER=smtp`):

- Server `smtp.hostinger.com`, port `465` with implicit TLS (or `587`, where STARTTLS is required before login). TLS 1.2 or newer only.
- Log in with a Hostinger mailbox (for example `no-reply@<domain>`); `EMAIL_FROM` must be that same address, because Hostinger rejects mail sent as anyone else.
- In Cloudflare DNS, keep Hostinger's SPF (`include:_spf.mail.hostinger.com`), DKIM and DMARC records for the domain, or mail lands in spam.
- Hostinger limits how many messages a mailbox may send per day; check the plan's limit before bulk sending (candidate notifications), and switch those to Resend or a dedicated sender if needed.
- The login is checked when the API starts; a failure is logged and the API keeps serving.

**Resend** (`EMAIL_PROVIDER=resend`) remains available:

- All email is sent from the `email` queue, never inline in a request.
- Templates are versioned in the repository. Sender domain authenticated with SPF, DKIM and DMARC.
- Delivery webhooks (bounces, complaints) are verified with `RESEND_WEBHOOK_SECRET` and suppress further sends to bad addresses.

## Web Push and Firebase Cloud Messaging

- Browser push uses the standard Web Push protocol with VAPID keys (`web-push`). FCM (`firebase-admin`) is used for future native mobile apps and Android browsers where appropriate.
- Subscriptions and device tokens are stored per user and device and deleted when the push service reports them as expired (HTTP 404/410).
- Push payloads contain no sensitive content (for example "You have a new message", not the message text).

## Google and Apple sign-in

Code: `src/integrations/google/google-sign-in.ts` (Google), `src/integrations/firebase/firebase-auth.ts`
(Apple) and `src/gateway/candidate-auth/candidate-sso.service.ts` (account rules, shared by both).

**Google (directly, no third party):**

1. The webapp opens Google's own pop-up with Google Identity Services (authorization code
   flow, `ux_mode: popup`, scopes `openid email profile`) and sends the one-time code to
   `POST /api/v1/auth/oauth/google`. A random `state` value guards the pop-up reply.
2. The API exchanges the code with Google using the client secret (redirect URI
   `postmessage`), then verifies the returned ID token with `google-auth-library`: Google's
   signature, issued for `GOOGLE_CLIENT_ID`, Google as issuer, not expired. Only a verified
   email is accepted.
3. Errors: a used, expired or forged code answers `SSO_FAILED` (`INVALID_CODE`). A wrong
   client ID or secret, rate limiting, or Google unreachable answers `SSO_UNAVAILABLE` and is
   logged as an error (look there first if every Google sign-in fails).

**Apple (through Firebase):** the webapp opens the Apple pop-up with the Firebase JS SDK (no
Firebase session is kept) and sends the Firebase ID token to `POST /api/v1/auth/oauth/firebase`.
The API verifies it with the Firebase Admin SDK (signature, this project, expiry, not revoked).
Only `apple.com` sign-ins are accepted there.

**Account rules (both providers):** the API applies StudiPod's rules and starts its own session
(the usual refresh cookie): a linked login logs in; a new email creates a verified account; an
email that already has a password answers `SSO_EMAIL_HAS_PASSWORD`; a provider-only account
links the other provider too. Links are stored in `user_identities` (provider + the provider's
own ID, Google's `sub`). Logins linked earlier through Firebase stored the same Google `sub`,
so they keep working.

### Setting up Google sign-in (done by a project owner)

1. Google Cloud console, the project used for StudiPod (the Firebase project `studipodsss`
   is a Google Cloud project too and can be reused): **APIs & Services > OAuth consent
   screen**: app name StudiPod, support email, the `studipod.com` domain, scopes `openid`,
   `email`, `profile`. Publish it (in "Testing" only listed test users can sign in).
2. **APIs & Services > Credentials > Create credentials > OAuth client ID**, type **Web
   application**:
   - Authorised JavaScript origins: `https://app.studipod.com` and, for development,
     `http://localhost:3100`.
   - Authorised redirect URIs: none are needed for the pop-up flow.
3. The **client ID** goes into the API's `GOOGLE_CLIENT_ID` and the webapp's
   `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (public). The **client secret** goes only into the API's
   `GOOGLE_CLIENT_SECRET` (secret; never in the webapp).

### Setting up Apple sign-in through Firebase (done by a project owner)

1. Firebase console: Authentication > Sign-in method: enable **Apple** once the Apple
   Developer Program membership exists (Services ID, Team ID, Key ID and `.p8` key go into
   the Apple provider form).
2. Authentication > Settings > User account linking: choose **Create multiple accounts for
   each identity provider**; the API links accounts itself.
3. Authentication > Settings > Authorized domains: add `app.studipod.com` (and `localhost`).
4. Project settings > Your apps: a **Web app**; its `apiKey`, `authDomain`, `projectId` and
   `appId` go into the webapp's `NEXT_PUBLIC_FIREBASE_*` variables.
5. Project settings > Service accounts: generate a private key; its `project_id`,
   `client_email` and `private_key` go into the API's `FIREBASE_*` variables (secret).

Cost: Google sign-in is free. Apple sign-in needs the paid Apple Developer Program.

## Calendars: Google Calendar and Outlook

Code: `src/modules/calendar` (rules in its README), routes in `src/gateway/calendar`. One-way:
StudiPod writes confirmed sessions into the candidate's calendar and never reads it. OAuth 2.0
authorization code with PKCE; the provider redirects the browser to the API, which redirects
it back to the webapp. Optional: without a client ID and secret a calendar is listed as not
available and nothing else changes.

### Setting up Google Calendar (done by a project owner)

1. Google Cloud console, the StudiPod project: **APIs & Services > Library > Google Calendar
   API > Enable**.
2. **OAuth consent screen > Data access > Add or remove scopes**: add
   `https://www.googleapis.com/auth/calendar.events` (with `openid` and `email`, already there
   for sign-in). It is a sensitive scope: Google reviews the app before people outside the
   test users can connect.
3. **Credentials**: either reuse the sign-in client (leave `GOOGLE_CALENDAR_CLIENT_ID` and
   `GOOGLE_CALENDAR_CLIENT_SECRET` empty) or create another **Web application** client and
   set both. On the client used, add the **Authorised redirect URI**
   `https://apidev.studipod.com/api/v1/calendar/google/callback` (development API) and the
   production one, `https://<api host>/api/v1/calendar/google/callback`.

### Setting up Outlook (done by a project owner)

1. Microsoft Entra admin center (portal.azure.com > Microsoft Entra ID) > **App
   registrations > New registration**: name StudiPod, supported account types **Accounts in
   any organizational directory and personal Microsoft accounts**, redirect URI platform
   **Web**: `https://apidev.studipod.com/api/v1/calendar/microsoft/callback` (add the
   production one too).
2. **API permissions > Add a permission > Microsoft Graph > Delegated**: `Calendars.ReadWrite`,
   `offline_access`, `openid`, `email`. Remove `User.Read` (not needed).
3. **Certificates & secrets > New client secret**. Set `MICROSOFT_CALENDAR_CLIENT_ID` (the
   Application (client) ID) and `MICROSOFT_CALENDAR_CLIENT_SECRET` (the secret's Value). The
   secret expires: put the date in the calendar and rotate it before then.
4. Leave `MICROSOFT_CALENDAR_TENANT` as `common`.
