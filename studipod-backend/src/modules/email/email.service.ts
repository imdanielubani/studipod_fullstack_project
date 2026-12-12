import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import { Resend } from 'resend';
import { appConfig } from '../../config/app.config';
import { emailConfig } from '../../config/email.config';
import { EmailDeliveryRecorder } from './email-delivery-recorder';

/** What the delivery log needs to know about a candidate email (never its content). */
export interface EmailTracking {
  readonly templateKey: string;
  readonly userId?: string | null;
  readonly ref?: Readonly<Record<string, string>>;
  /** Set by the worker, which keeps its own delivery row up to date. */
  readonly deliveryId?: string;
}

export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  /** Candidate emails carry this so they appear in the delivery log. */
  readonly tracking?: EmailTracking;
}

type EmailSettings = ConfigType<typeof emailConfig>;

const LOCAL_ENVIRONMENTS = new Set(['development', 'test']);
const SMTP_TIMEOUTS = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 };
const SMTP_MAX_CONNECTIONS = 2;

/** Lists missing settings for the chosen provider, so start-up fails with a clear message. */
export function findEmailConfigProblems(settings: EmailSettings, environment: string): string[] {
  switch (settings.provider) {
    case 'smtp':
      return [
        ...(settings.smtp.host ? [] : ['SMTP_HOST is not set']),
        ...(settings.smtp.user ? [] : ['SMTP_USER is not set']),
        ...(settings.smtp.password ? [] : ['SMTP_PASSWORD is not set']),
      ];
    case 'resend':
      return settings.resendApiKey ? [] : ['RESEND_API_KEY is not set'];
    case 'log':
      return LOCAL_ENVIRONMENTS.has(environment)
        ? []
        : ['EMAIL_PROVIDER is "log" (or no provider is configured) outside development and test'];
  }
}

/**
 * Transactional email through SMTP (for example Hostinger) or Resend.
 * In development and test without a provider, messages are written to the log
 * so sign-in codes and password links can be used locally.
 */
@Injectable()
export class EmailService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailService.name);
  private readonly smtp: Transporter | null;
  private readonly resend: Resend | null;

  constructor(
    @Inject(emailConfig.KEY) private readonly email: EmailSettings,
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
    @Optional() private readonly recorder: EmailDeliveryRecorder | null = null,
  ) {
    const problems = findEmailConfigProblems(email, app.environment);
    if (problems.length > 0) {
      throw new Error(`Invalid email configuration: ${problems.join('; ')}`);
    }
    this.smtp =
      email.provider === 'smtp'
        ? createTransport({
            host: email.smtp.host,
            port: email.smtp.port,
            secure: email.smtp.secure,
            // On 587, refuse to send credentials or mail before STARTTLS.
            requireTLS: !email.smtp.secure,
            auth: { user: email.smtp.user, pass: email.smtp.password },
            tls: { minVersion: 'TLSv1.2' },
            pool: true,
            maxConnections: SMTP_MAX_CONNECTIONS,
            ...SMTP_TIMEOUTS,
          })
        : null;
    this.resend = email.provider === 'resend' ? new Resend(email.resendApiKey) : null;
  }

  /** Checks the SMTP login at start-up. A failure is logged, not fatal: the API still serves. */
  async onModuleInit(): Promise<void> {
    if (!this.smtp) return;
    try {
      await this.smtp.verify();
      this.logger.log(`SMTP ready (${this.email.smtp.host}:${this.email.smtp.port})`);
    } catch (error: unknown) {
      this.logger.error(
        `SMTP check failed for ${this.email.smtp.host}:${this.email.smtp.port}: ${describe(error)}`,
      );
    }
  }

  onModuleDestroy(): void {
    this.smtp?.close();
  }

  async send(message: EmailMessage): Promise<void> {
    const deliveryId = this.recorder ? await this.recorder.start(message) : null;
    try {
      await this.deliver(message);
    } catch (error: unknown) {
      await this.recorder?.finish(deliveryId, error);
      throw error;
    }
    await this.recorder?.finish(deliveryId);
  }

  private async deliver(message: EmailMessage): Promise<void> {
    if (this.smtp) {
      await this.smtp.sendMail({
        from: this.email.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        ...(this.email.replyTo ? { replyTo: this.email.replyTo } : {}),
      });
      return;
    }
    if (this.resend) {
      const { error } = await this.resend.emails.send({
        from: this.email.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
        ...(this.email.replyTo ? { replyTo: this.email.replyTo } : {}),
      });
      if (error) throw new Error(`Resend rejected the email: ${error.name}`);
      return;
    }
    this.logger.log(`[local email] to=${message.to} subject="${message.subject}"\n${message.text}`);
  }

  /**
   * Sends without making the caller wait. Used where response time must not
   * reveal whether an account exists. Failures are logged, never thrown.
   */
  sendInBackground(message: EmailMessage): void {
    this.send(message).catch((error: unknown) => {
      this.logger.error(`Email "${message.subject}" could not be sent: ${describe(error)}`);
    });
  }
}

/** Error text without stack traces or SMTP transcripts (which can contain addresses). */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const code = 'code' in error && typeof error.code === 'string' ? ` [${error.code}]` : '';
  return `${error.message.split('\n')[0] ?? error.name}${code}`;
}
