# Email

**Status:** transactional sending implemented (`EmailService`); delivery webhooks and candidate templates not yet.

**Responsibility:** sending transactional email through SMTP (Hostinger) or Resend.

- `EMAIL_PROVIDER` picks the provider: `smtp`, `resend` or `log`. When empty: SMTP if `SMTP_HOST` is set, else Resend if `RESEND_API_KEY` is set, else `log`.
- `log` (development and test only) writes each message to the API log instead of sending it, so sign-in codes and password links work without a provider.
- The API refuses to start if the chosen provider's settings are incomplete, and never silently drops email in staging or production.
- `sendInBackground` is used where response time must not reveal whether an account exists; failures are logged.

## Templates

Emails are React components ([React Email](https://react.email)) rendered to HTML on the server, each with a hand-written plain-text version.

| Path                              | Contents                                                                                                               |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `templates/brand.ts`              | Colours and fonts (from the admin dashboard design tokens) and the per-environment brand settings                      |
| `templates/email-layout.tsx`      | Shared layout (logo, card, footer) and blocks: `Paragraph`, `PrimaryButton`, `CodeBox`, `DetailList`, `SecurityNotice` |
| `render-email.ts`                 | Turns a template into the message `EmailService` sends                                                                 |
| `../authentication/admin/emails/` | The StudiPod Admin emails                                                                                              |

Preview every email locally: `pnpm build && pnpm email:preview`, then open `email-previews/index.html`. To add an email, write a builder that returns `{ subject, element, text }` using the layout blocks, add a sample to `src/cli/preview-emails.ts`, and test it like `admin-email-templates.spec.ts`.

The logo comes from `EMAIL_LOGO_URL` (default: the admin dashboard's public `/logos/studipod-logo.png`); it must be a public HTTPS address, because email apps cannot load local or private images. Without it, the alt text "StudiPod" is shown.

Sending moves to a BullMQ queue (with retries) when the worker process exists; see [background-jobs.md](../../../docs/architecture/background-jobs.md). Provider details: [integrations.md](../../../docs/integrations/integrations.md#email-hostinger-smtp-current-or-resend).
