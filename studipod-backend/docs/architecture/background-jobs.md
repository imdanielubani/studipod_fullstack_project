# Background jobs

> **Status:** built for notifications. The worker is `src/worker.main.ts` (`dist/worker.main.js`, service `worker`, no HTTP). Code lives in [`src/queues/`](../../src/queues/README.md).

## Components

| Component         | Location                 | Role                                                                      |
| ----------------- | ------------------------ | ------------------------------------------------------------------------- |
| Queue definitions | `src/queues/jobs/`       | Queue names, job names, typed payloads (ids only) and job options         |
| Producers         | `src/queues/producers/`  | `NotificationsProducer`, used by the API and the worker to enqueue jobs   |
| Processors        | `src/queues/processors/` | `NotificationsProcessor` and the BullMQ `Worker`; run only in the worker  |
| Schedules         | BullMQ job schedulers    | Daily and hourly repeatable jobs, registered when the worker starts (UTC) |

The API only **produces** jobs. Only the worker **consumes** them. Enqueueing never fails a request: it times out after 3 seconds and is logged.

## The `notifications` queue

| Job                  | Payload                                                  | When                                                                                                                                                 | Options                                                                            |
| -------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `deliver`            | `{notificationKey, userId, ref, channels?, deliveryId?}` | Any notification with push or email                                                                                                                  | 5 attempts, exponential backoff from 10 s                                          |
| `message-email`      | `{userId, conversationId}`                               | 15 minutes after a message; emails only if still unread (once per unread stretch)                                                                    | job id `message-email:<conversationId>:<userId>`                                   |
| `session-reminder`   | `{sessionId, userId, which, startsAt}`                   | `firstBefore` and `secondBefore` from the session rule, planned when a session is booked or moved                                                    | job id `session-reminder[-second]:<sessionId>:<userId>`, removed on cancel or move |
| `room-open`          | `{sessionId, userId, startsAt}`                          | 10 minutes before the session when `roomOpen` is on                                                                                                  | job id `room-open:<sessionId>:<userId>`                                            |
| `purge`              | `{}`                                                     | Daily 03:00 UTC: deliveries older than 30 days, notifications older than 90 days                                                                     | scheduler `notifications-purge`                                                    |
| `come-back`          | `{}`                                                     | Daily 09:00 UTC, only when the inactivity rule's `comeBack` is on                                                                                    | scheduler `notifications-come-back`                                                |
| `exam-day`           | `{}`                                                     | Daily 06:00 UTC, only when `examDays` is on                                                                                                          | scheduler `notifications-exam-day`                                                 |
| `verify-reminders`   | `{}`                                                     | Hourly at :20 UTC: reminders to verify an email, about 24 hours and 3 days after an email sign-up, pages of 200                                      | scheduler `candidate-verify-reminders`                                             |
| `announcement`       | `{announcementId, after?}`                               | An administrator's announcement, sent now or started at its time: one batch of 500 people of its audience per job, the next batch queued by the last | job id `announcement:<id>:<after or start>`                                        |
| `announcement-start` | `{announcementId}`                                       | A scheduled announcement's time: starts it if still scheduled, waiting 10 minutes after another that just started                                    | delayed; job id `announcement-start:<id>:<time>`, removed on cancel                |
| `announcement-sweep` | `{}`                                                     | Every 5 minutes: starts scheduled announcements whose time passed without a start job                                                                | scheduler `notifications-announcement-sweep`                                       |

A `deliver` job for several channels is split into one job per channel, so a retry never sends a channel twice. Each channel writes one `NotificationDelivery` row (the Delivery log) and updates it on every attempt; the last failed attempt marks it `failed` and sends `notifications:failed` to admins. Verification reminders are claimed with a conditional update of `users.verify_reminders` in the same transaction as the new code, so overlapping runs or several workers send each one once (at most once: a failed send is not repeated). Reminders re-check the session (still confirmed, same start, person still in it) before sending. In-app notifications are written by the API synchronously (reminders by the worker), so the bell works even when the worker is down.

## Reliability rules

1. **Idempotent processors.** Every job can run more than once safely (BullMQ guarantees at-least-once delivery).
2. **Retries with exponential backoff:** 5 attempts from 10 seconds. Push 404/410 removes the subscription instead of retrying.
3. **Failed jobs are kept** for 7 days; completed jobs are trimmed (`removeOnComplete: { count: 1000 }`, or removed at once for jobs with a fixed id so they can be planned again).
4. **Small payloads.** Jobs carry ids, never content or personal data; processors load current state from PostgreSQL.
5. **Enqueue after commit.** Hooks run after the transaction that made the change.
6. **Graceful shutdown.** The worker closes on `SIGTERM` (Nest shutdown hooks) and finishes active jobs first.
7. **Valkey must not evict.** `maxmemory-policy noeviction` is set in `valkey.conf`; queue keys use the `BULLMQ_PREFIX` prefix.
