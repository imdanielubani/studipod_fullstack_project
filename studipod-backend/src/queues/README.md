# Queues

BullMQ on Valkey (`BULLMQ_PREFIX`). The API and the worker produce jobs; only the worker process (`src/worker.main.ts`, `dist/worker.main.js`) consumes them. See [background-jobs.md](../../docs/architecture/background-jobs.md).

| Path                                    | Role                                                                                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jobs/notification-jobs.ts`             | The `notifications` queue: job names, payloads (ids only), job ids for reminders, options (5 attempts, exponential from 10 s) and the daily schedules.   |
| `producers/notifications.producer.ts`   | `NotificationsProducer` and the global `QueuesModule`. Enqueueing times out after 3 seconds and never throws.                                            |
| `processors/notifications.processor.ts` | What each job does: deliver (one channel per job), the unread-message email, session reminders, room open, purge, come-back, exam-day, verify-reminders. |
| `processors/notifications.worker.ts`    | The BullMQ `Worker` (concurrency 10) and the job schedulers, started with the worker process.                                                            |
| `worker.module.ts`                      | The worker's Nest application context. No HTTP.                                                                                                          |
