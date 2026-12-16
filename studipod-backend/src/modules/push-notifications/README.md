# Push notifications

**Status:** Web Push built; Firebase Cloud Messaging (mobile apps) not yet.

**Responsibility:** Browser push subscriptions and sending Web Push with VAPID.

| File                            | Role                                                                                                                                                                                                                                                             |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `push-sender.ts`                | `PushSender`: whether push is set up (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), the public key, and sending one payload. 404/410 answers mean the subscription is gone. The web-push library sits behind `WEB_PUSH_CLIENT` so tests use a fake. |
| `push-subscriptions.service.ts` | Saves a browser subscription (`push_subscriptions`, unique per endpoint, at most 10 per person) with the sign-in (`session_id`) it was saved with, forgets it, and sends the test notification (`POST /notifications/push-subscriptions/test`).                  |
| `session-push-subscriptions.ts` | Push follows the sign-in: `forgetPushOfEndedSessions` removes the subscriptions of sessions that just ended, and `LIVE_SESSION_PUSH_FILTER` keeps sends to browsers still signed in.                                                                             |
| `push-actions.ts`               | The buttons under a push (`reply`, `join`, `view`): each only opens a webapp path.                                                                                                                                                                               |
| `push-notifications.errors.ts`  | `notifications.push_no_device` (404) and `notifications.push_test_failed` (502) for the test notification.                                                                                                                                                       |
| `push-notifications.module.ts`  | Provides the sender and the service; loads web-push on first send.                                                                                                                                                                                               |

## Payload

What the webapp's service worker (`src/lib/pwa/service-worker/sw.ts`) receives, as JSON:

| Field        | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`      | The push words' title (lock-screen safe).                                                                                                                                                                                                                                                                                                                                                                                                            |
| `body`       | The push words' body.                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `href`       | The webapp path the notification opens (the worker only opens same-site paths).                                                                                                                                                                                                                                                                                                                                                                      |
| `tag`        | One notification per conversation or session: a newer one replaces it.                                                                                                                                                                                                                                                                                                                                                                               |
| `badgeCount` | Unread in-app notifications, for the number on the installed app's icon (optional).                                                                                                                                                                                                                                                                                                                                                                  |
| `actions`    | Optional buttons `[{ action: 'reply' \| 'join' \| 'view', href }]`: messages and group mentions get Reply (the conversation), session reminders, an open room and "partner waiting" get Join (`/sessions/<id>`), partner requests and expiring requests get View. Grouped notices use a tag per message or group (`eventPushTag`), so a newer push replaces the older one. They only open a page: the worker holds no token and never calls the API. |

Nothing else personal is sent.

## Sessions

Each subscription keeps the candidate session that saved it (`session_id`, nullable for rows saved before 2026-12-16; the webapp sends its subscription again on every start, which links them). When a session ends its subscriptions are deleted:

- log out (`POST /auth/log-out`; `allDevices` removes every one), and the session ending itself (idle, reused refresh token, suspended account),
- Settings › Password & security: log out one device, log out every other device, change the password,
- email change confirmed, password reset that logs out everywhere,
- administrators: block, sign out everywhere, approve a deactivation (closure), Moderation suspend or block. Erasure deletes the account and its subscriptions with it.

When every other session ends, rows without a session go too (the browser still signed in links its own again). Sending also skips any subscription whose session has ended.

Without the VAPID keys push is "not set up": `GET /notifications/preferences` answers `push.isAvailable: false`, subscribing answers 409 `notifications.push_unavailable`, and push deliveries are skipped with reason `not-set-up`. Generate keys with `npx web-push generate-vapid-keys` and set them in the environment of the API and the worker.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
