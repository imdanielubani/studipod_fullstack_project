# Email

**Status:** transactional sending (`EmailService`) and editable candidate and staff emails implemented; delivery webhooks not yet.

**Responsibility:** sending transactional email through SMTP (Hostinger) or Resend.

- `EMAIL_PROVIDER` picks the provider: `smtp`, `resend` or `log`. When empty: SMTP if `SMTP_HOST` is set, else Resend if `RESEND_API_KEY` is set, else `log`.
- `log` (development and test only) writes each message to the API log instead of sending it, so sign-in codes and password links work without a provider.
- The API refuses to start if the chosen provider's settings are incomplete, and never silently drops email in staging or production.
- `sendInBackground` is used where response time must not reveal whether an account exists; failures are logged.

## Templates

Every email is editable on the admin dashboard (Settings › Email templates, `emails.view` and `emails.manage`). Candidates (webapp) and staff (admin dashboard) have their own emails and their own branding.

| Path                                      | Contents                                                                                                                                                                                                                                                                                            |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content/candidate-templates.ts`          | The candidate account emails (verify email, verification reminders, email verified, password, account and moderation emails): fields an administrator can edit (with default wording), `{{placeholders}}`, sample data, and blocks                                                                  |
| `content/account-settings-templates.ts`   | Emails from the webapp's Settings: confirm a new email (to the new address), email change requested (to the old one, new address masked), Google or Apple connected, and Download your data ready (a 7-day link). Password changed in Settings reuses `candidate.password-changed` (scope `others`) |
| `content/notification-email-templates.ts` | The candidate emails for messages, sessions, reminders, partner requests and announcements (sent through Notifications)                                                                                                                                                                             |
| `content/event-email-templates.ts`        | Removed from a study group, made the owner, group deleted (group "Study groups") and a partner request expiring tomorrow (group "Partners")                                                                                                                                                         |
| `content/staff-templates.ts`              | The staff emails                                                                                                                                                                                                                                                                                    |
| `content/template-registry.ts`            | Lookup, placeholder filling, and the checks on edited wording                                                                                                                                                                                                                                       |
| `content/branding-defaults.ts`            | Colours, the Need help card (support email, Contact Center number, button) and footer before anyone changes them                                                                                                                                                                                    |
| `content/render-template.ts`              | Wording + branding + data → subject, HTML and plain text                                                                                                                                                                                                                                            |
| `templates/email-layout.tsx`              | The design: logo bar, banner, label and heading, blocks, Need help card, footer with social links                                                                                                                                                                                                   |
| `templates/brand.ts`                      | Fixed colours and fonts, the branding types, and automatic text colours for readability                                                                                                                                                                                                             |
| `email-content.service.ts`                | Reads saved wording and branding (cached for a minute; defaults when the database can't be read) and composes each email                                                                                                                                                                            |
| `../admin/emails/`                        | The dashboard API: wording, preview, test email, branding, logo and banner uploads                                                                                                                                                                                                                  |

Sign-up emails: **Verify email** (`candidate.verify-email`, the code, at sign-up and on resend), **Verify email reminder** (`candidate.verify-email-reminder`, a new code about 24 hours and 3 days after an unverified email sign-up, `which` = `first` or `final`, sent by the worker) and **Email verified** (`candidate.account-verified`, once, `setUp` = `unfinished` opens set-up, `finished` opens Home). All three say how long a code lasts and where to get a new one in the same words. Rules: [`src/gateway/README.md`](../../gateway/README.md).

Only wording that differs from the default is stored, so defaults changed in code still reach emails nobody edited. Codes, links and detail rows always come from the code, so an edit can't remove them; the plain-text version is built from the same blocks as the HTML.

Preview every email with the default branding: `pnpm build && pnpm email:preview`, then open `email-previews/index.html`. To add an email, add a definition to `content/*-templates.ts`, its key to `EmailTemplateKey`, and send it with `EmailContentService.compose(key, to, data)`; `template-registry.spec.ts` checks every definition renders.

Default images are served by the admin dashboard (`public/logos`, `public/email`, made by `scripts/email-assets/generate.mjs`) from `EMAIL_ASSETS_URL` (default: `ADMIN_DASHBOARD_URL`). Uploaded logos and banners go to the public storage bucket. Both must be public HTTPS addresses, because email apps cannot load local or private images.

Sending moves to a BullMQ queue (with retries) when the worker process exists; see [background-jobs.md](../../../docs/architecture/background-jobs.md). Provider details: [integrations.md](../../../docs/integrations/integrations.md#email-hostinger-smtp-current-or-resend).
