# Notifications

**Status:** built.

**Responsibility:** In-app notifications, people's notification preferences, the catalogue of messages StudiPod sends, the delivery log, and the events the rest of the API raises when something happens. Fans out to push and email through the worker.

## Pieces

| File                                    | Role                                                                                                                                                                                                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `notification-catalogue.ts`             | The 21 notification keys: group, channels, always-on, admin name, when sent, email template, default push and in-app words, fields (`{{partnerName}}` …), rendering and checks (push 50/120, in-app 60/140 characters).                                      |
| `notifications.service.ts`              | In-app rows (`notifications` table): create, one unread message notice per conversation (`threadKey`), list with a cursor, unread count, mark read, delete one, clear all. Publishes `notification:created`, `notification:read` and `notification:deleted`. |
| `notification-events.service.ts`        | `NotificationEvents`, the facade feature code calls after a change commits: messages, blocks, partner requests, sessions, moderation. Never throws.                                                                                                          |
| `announcement-sender.service.ts`        | Used by the worker: sends an administrator's announcement one batch (500 people) per job, in-app once per person and push or email through the usual deliveries.                                                                                             |
| `notification-dispatcher.service.ts`    | Used by the worker: sends one channel of one message (push via web-push, email via `EmailService`) after checking the account, the admin's switches and rules, the person's preferences and quiet hours.                                                     |
| `notification-preferences(.service).ts` | Email and push per group (`messages`, `sessions`, `partners`, `reminders`, `announcements`, `account`; account can't be turned off), quiet hours.                                                                                                            |
| `notification-settings.store.ts`        | Published push/in-app words, switches and reminder rules, cached 30 seconds.                                                                                                                                                                                 |
| `notification-content.service.ts`       | Loads the names, session titles and times (in the reader's time zone) and message previews a message needs. Removed messages never show a preview.                                                                                                           |
| `notification-delivery-log.ts`          | One `notification_deliveries` row per message and channel; ids only, never content.                                                                                                                                                                          |
| `reminder-rules.ts`                     | Session, inactivity and billing rules: defaults, validation, reminder times.                                                                                                                                                                                 |

## Rules

- In-app rows are written synchronously by the API, so the bell works even if the worker is down. Push and email go through the `notifications` queue.
- Every candidate email sent by `EmailService` is logged in the delivery log (see `src/modules/email/email-delivery-recorder.ts`).
- Suspended or blocked people get only safety notices (`safety-only`); deactivated people none (`deletion-only`).
- Raising a notification must never fail the request: every hook catches and logs.
- No long dashes in any copy, and full names everywhere.

## Partner requests

| Key                        | To            | Channels            | Words (default)                                                                                 | Opens                    |
| -------------------------- | ------------- | ------------------- | ----------------------------------------------------------------------------------------------- | ------------------------ |
| `partner.request-received` | The recipient | in-app, push, email | "New partner request" / "{{partnerName}} wants to be your study partner."                       | `/partners?tab=requests` |
| `partner.request-accepted` | The sender    | in-app, push, email | "Partner request accepted" / "{{partnerName}} accepted your request. You can message them now." | `/partners?tab=partners` |

- Raised by `PartnerRequestsService` after the request is saved (or accepted) through `NotificationEvents.partnerRequestChanged`; it never fails the request.
- Declined, withdrawn and expired requests send nothing: declining is private in the product (Find partners), so the sender isn't told. Removing a partner isn't told either.
- Nothing when either person blocked the other (checked when raised and again in the worker before push and email), and nothing to someone who isn't active (suspended or blocked people get safety notices only; deactivated people none).
- Push words carry only the other person's full name, so they are safe on a lock screen. Emails: `candidate.partner-request` and `candidate.partner-accepted` (group "Partners" in Email templates).
- Preferences: their own group `partners` ("Partner requests"), email and push on by default. A separate group, because people who want session reminders may not want request emails, and the other way round.

## Announcements

`account.announcement`: an administrator's message to every active candidate (admin Notifications › Announcements, `notifications.announce`). The title (50 characters) and message (120, the push limits) are stored on the `announcements` row and filled into `{{announcementTitle}}` and `{{announcementBody}}`; the push and in-app words can still be changed in Templates, and the email is `candidate.announcement`.

- The administrator picks push and email; in-app always goes. Each person's `announcements` group ("News from StudiPod", on by default) and quiet hours apply to push and email. Suspended, blocked and closed accounts get nothing (the account checks are the usual ones).
- Confirmed with the administrator's emailed 6-digit code (same rules as Users and Moderation: 10 minutes, 5 tries then a lock, 3 resends). One announcement every 10 minutes across all administrators, checked under a database lock. Every step is audited (`admin.notifications.announcement_*`).
- The worker sends 500 people per `announcement` job, in id order, keeping its place in `announcements.cursor`; people who signed up after it was confirmed don't get it. A retried batch never creates a second in-app notice. Counts: in-app on the row, push and email from the delivery log (30 days).

## Deleting

`DELETE /notifications/:id` (204, 404 when it isn't theirs) and `DELETE /notifications?upTo=` (Clear all: every notification, read or not, created at or before `upTo`, so one that arrives while the confirmation is open stays). Both send `notification:deleted { ids, unreadCount }` (`ids: null` for Clear all) so the person's other tabs and devices update.

## Push not set up

Without `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` on the API and the worker, every push is skipped as `not-set-up`. `GET /admin/notifications/templates` and `GET /admin/notifications/announcements` return `pushAvailable` (never the keys) so the dashboard can warn.

REST: `src/gateway/notifications` (webapp) and `src/modules/admin/notifications` (dashboard). Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
