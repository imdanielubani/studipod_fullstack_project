# Queues

BullMQ on Valkey (`BULLMQ_PREFIX`). The API and the worker produce jobs; only the worker process (`src/worker.main.ts`, `dist/worker.main.js`) consumes them. See [background-jobs.md](../../docs/architecture/background-jobs.md).

| Path                                    | Role                                                                                                                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jobs/notification-jobs.ts`             | The `notifications` queue: job names, payloads (ids only), job ids for reminders, options (5 attempts, exponential from 10 s) and the daily schedules.                  |
| `producers/notifications.producer.ts`   | `NotificationsProducer` and the global `QueuesModule`. Enqueueing times out after 3 seconds and never throws.                                                           |
| `processors/notifications.processor.ts` | What each job does: deliver (one channel per job), the unread-message email, session reminders, room open, purge, come-back, exam-day, verify-reminders.                |
| `processors/notifications.worker.ts`    | The BullMQ `Worker` (concurrency 10) and the job schedulers, started with the worker process.                                                                           |
| `worker.module.ts`                      | The worker's Nest application context. No HTTP.                                                                                                                         |
| `jobs/feed-media-jobs.ts`               | The `feed-media` queue: `fast-start` (move a stored video's `moov` before its media, no re-encoding) and `remove-replaced` (delete the old copy once its links expire). |
| `producers/feed-media.producer.ts`      | `FeedMediaProducer` and the global `FeedMediaQueueModule`. Queued after a direct video upload is finished. Never throws.                                                |
| `processors/feed-media.processor.ts`    | Rewrites the video to `<key>-faststart.<ext>`, points the upload, post media, reel and story at it in one transaction, deletes the old copy two signing windows later.  |
| `processors/feed-media.worker.ts`       | The BullMQ `Worker` of `feed-media`, concurrency 1 (a rewrite holds one video, up to 100 MB, in memory).                                                                |

Event notices on the same queue: `partner-waiting` (one per session and person who joined the room, 2 minutes after the start, cancelled with the session's other reminders) and `partner-request-expiry` (hourly at :50, reminds recipients a day before a partner request expires). See `src/modules/notifications/README.md`.
