import { registerAs } from '@nestjs/config';
import { readBool, readInt, readString } from './config.helpers';

export type EmailProvider = 'smtp' | 'resend' | 'log';

const PROVIDERS: readonly EmailProvider[] = ['smtp', 'resend', 'log'];
const SMTPS_PORT = 465;
const DEFAULT_SUPPORT_EMAIL = 'support@studipod.com';

/**
 * Which service sends email. EMAIL_PROVIDER wins when set; otherwise SMTP is
 * used when SMTP_HOST is set, then Resend when RESEND_API_KEY is set, and
 * finally "log" (development and test only: messages are written to the log).
 */
export function resolveEmailProvider(
  explicit: string,
  smtpHost: string,
  resendApiKey: string,
): EmailProvider {
  if (explicit) {
    if (!PROVIDERS.includes(explicit as EmailProvider)) {
      throw new Error(`EMAIL_PROVIDER must be one of ${PROVIDERS.join(', ')} (got "${explicit}")`);
    }
    return explicit as EmailProvider;
  }
  if (smtpHost) return 'smtp';
  if (resendApiKey) return 'resend';
  return 'log';
}

export const emailConfig = registerAs('email', () => {
  const smtpHost = readString('SMTP_HOST');
  const smtpPort = readInt('SMTP_PORT', SMTPS_PORT);
  const resendApiKey = readString('RESEND_API_KEY');
  const replyTo = readString('EMAIL_REPLY_TO');
  const dashboardUrl = readString('ADMIN_DASHBOARD_URL', 'http://localhost:3200').replace(
    /\/+$/,
    '',
  );
  const assetsUrl = (readString('EMAIL_ASSETS_URL') || dashboardUrl).replace(/\/+$/, '');
  return {
    provider: resolveEmailProvider(
      readString('EMAIL_PROVIDER').toLowerCase(),
      smtpHost,
      resendApiKey,
    ),
    from: readString('EMAIL_FROM', 'Studipod <no-reply@example.com>'),
    replyTo,
    brand: {
      productName: 'StudiPod',
      /**
       * Where the default email images are served (the admin dashboard's public
       * folder): logos, banners and social icons. Must be a public HTTPS URL in
       * production: email clients cannot load private images.
       */
      assetsUrl,
      logoUrl: readString('EMAIL_LOGO_URL') || `${assetsUrl}/logos/studipod-logo.png`,
      logoOnDarkUrl:
        readString('EMAIL_LOGO_ON_DARK_URL') || `${assetsUrl}/logos/studipod-logo-reverse.png`,
      /** The default support address in emails; administrators can change it in Settings. */
      supportEmail: readString('EMAIL_SUPPORT_ADDRESS') || DEFAULT_SUPPORT_EMAIL,
    },
    resendApiKey,
    resendWebhookSecret: readString('RESEND_WEBHOOK_SECRET'),
    smtp: {
      /** Hostinger: smtp.hostinger.com */
      host: smtpHost,
      /** 465 = implicit TLS (SMTPS); 587 = STARTTLS. */
      port: smtpPort,
      secure: readBool('SMTP_SECURE', smtpPort === SMTPS_PORT),
      user: readString('SMTP_USER'),
      password: readString('SMTP_PASSWORD'),
    },
  };
});
