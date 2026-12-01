# Email

**Status:** transactional sending implemented (`EmailService`); delivery webhooks and candidate templates not yet.

**Responsibility:** sending transactional email through SMTP (Hostinger) or Resend.

- `EMAIL_PROVIDER` picks the provider: `smtp`, `resend` or `log`. When empty: SMTP if `SMTP_HOST` is set, else Resend if `RESEND_API_KEY` is set, else `log`.
- `log` (development and test only) writes each message to the API log instead of sending it, so sign-in codes and password links work without a provider.
- The API refuses to start if the chosen provider's settings are incomplete, and never silently drops email in staging or production.
- `sendInBackground` is used where response time must not reveal whether an account exists; failures are logged.

Sending moves to a BullMQ queue (with retries) when the worker process exists; see [background-jobs.md](../../../docs/architecture/background-jobs.md). Provider details: [integrations.md](../../../docs/integrations/integrations.md#email-hostinger-smtp-current-or-resend).
