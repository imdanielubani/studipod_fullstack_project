# Push notifications

**Status:** Web Push built; Firebase Cloud Messaging (mobile apps) not yet.

**Responsibility:** Browser push subscriptions and sending Web Push with VAPID.

| File                            | Role                                                                                                                                                                                                                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `push-sender.ts`                | `PushSender`: whether push is set up (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`), the public key, and sending one payload `{title, body, href, tag}`. 404/410 answers mean the subscription is gone. The web-push library sits behind `WEB_PUSH_CLIENT` so tests use a fake. |
| `push-subscriptions.service.ts` | Saves a browser subscription (`push_subscriptions`, unique per endpoint, at most 10 per person) and forgets it.                                                                                                                                                                             |
| `push-notifications.module.ts`  | Provides both; loads web-push on first send.                                                                                                                                                                                                                                                |

Without the VAPID keys push is "not set up": `GET /notifications/preferences` answers `push.isAvailable: false`, subscribing answers 409 `notifications.push_unavailable`, and push deliveries are skipped with reason `not-set-up`. Generate keys with `npx web-push generate-vapid-keys` and set them in the environment of the API and the worker.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
