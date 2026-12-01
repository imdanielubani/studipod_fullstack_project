import { registerAs } from '@nestjs/config';
import { readBool, readInt, readString } from './config.helpers';

export type EmailProvider = 'smtp' | 'resend' | 'log';

const PROVIDERS: readonly EmailProvider[] = ['smtp', 'resend', 'log'];
const SMTPS_PORT = 465;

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
  return {
    provider: resolveEmailProvider(
      readString('EMAIL_PROVIDER').toLowerCase(),
      smtpHost,
      resendApiKey,
    ),
    from: readString('EMAIL_FROM', 'Studipod <no-reply@example.com>'),
    replyTo: readString('EMAIL_REPLY_TO'),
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
