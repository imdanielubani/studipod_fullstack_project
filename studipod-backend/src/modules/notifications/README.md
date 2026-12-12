# Notifications

**Status:** built.

**Responsibility:** In-app notifications, people's notification preferences, the catalogue of messages StudiPod sends, the delivery log, and the events the rest of the API raises when something happens. Fans out to push and email through the worker.

## Pieces

| File                                    | Role                                                                                                                                                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `notification-catalogue.ts`             | The 14 notification keys: group, channels, always-on, admin name, when sent, email template, default push and in-app words, fields (`{{partnerName}}` …), rendering and checks (push 50/120, in-app 60/140 characters). |
| `notifications.service.ts`              | In-app rows (`notifications` table): create, one unread message notice per conversation (`threadKey`), list with a cursor, unread count, mark read. Publishes `notification:created` and `notification:read`.           |
| `notification-events.service.ts`        | `NotificationEvents`, the facade feature code calls after a change commits: messages, blocks, sessions, moderation. Never throws.                                                                                       |
| `notification-dispatcher.service.ts`    | Used by the worker: sends one channel of one message (push via web-push, email via `EmailService`) after checking the account, the admin's switches and rules, the person's preferences and quiet hours.                |
| `notification-preferences(.service).ts` | Email and push per group (`messages`, `sessions`, `reminders`, `account`; account can't be turned off), quiet hours.                                                                                                    |
| `notification-settings.store.ts`        | Published push/in-app words, switches and reminder rules, cached 30 seconds.                                                                                                                                            |
| `notification-content.service.ts`       | Loads the names, session titles and times (in the reader's time zone) and message previews a message needs. Removed messages never show a preview.                                                                      |
| `notification-delivery-log.ts`          | One `notification_deliveries` row per message and channel; ids only, never content.                                                                                                                                     |
| `reminder-rules.ts`                     | Session, inactivity and billing rules: defaults, validation, reminder times.                                                                                                                                            |

## Rules

- In-app rows are written synchronously by the API, so the bell works even if the worker is down. Push and email go through the `notifications` queue.
- Every candidate email sent by `EmailService` is logged in the delivery log (see `src/modules/email/email-delivery-recorder.ts`).
- Suspended or blocked people get only safety notices (`safety-only`); deactivated people none (`deletion-only`).
- Raising a notification must never fail the request: every hook catches and logs.
- No long dashes in any copy, and full names everywhere.

REST: `src/gateway/notifications` (webapp) and `src/modules/admin/notifications` (dashboard). Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
