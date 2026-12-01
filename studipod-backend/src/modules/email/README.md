# Email

**Status:** transactional sending implemented (`EmailService`); delivery webhooks and templates for candidate emails not yet.

**Responsibility:** sending transactional email through Resend.

- With `RESEND_API_KEY` set, messages go through Resend using `EMAIL_FROM` and `EMAIL_REPLY_TO`.
- In `development` and `test` without a key, messages are written to the log, so sign-in codes and password links can be used locally.
- In staging and production a missing key is an error, never a silent drop.
- `sendInBackground` is used where response time must not reveal whether an account exists; failures are logged.

Sending moves to a BullMQ queue (with retries) when the worker process exists; see [background-jobs.md](../../../docs/architecture/background-jobs.md).
