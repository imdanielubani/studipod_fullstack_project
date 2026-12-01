import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Resend } from 'resend';
import { appConfig } from '../../config/app.config';
import { emailConfig } from '../../config/email.config';

export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
}

const LOCAL_ENVIRONMENTS = new Set(['development', 'test']);

/**
 * Transactional email. Sends through Resend when RESEND_API_KEY is set.
 * Locally (development/test without a key) messages are written to the log so
 * sign-in codes and reset links can be used without an email provider.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly resend: Resend | null;

  constructor(
    @Inject(emailConfig.KEY) private readonly email: ConfigType<typeof emailConfig>,
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
  ) {
    this.resend = email.resendApiKey ? new Resend(email.resendApiKey) : null;
  }

  async send(message: EmailMessage): Promise<void> {
    if (!this.resend) {
      if (!LOCAL_ENVIRONMENTS.has(this.app.environment)) {
        throw new Error('RESEND_API_KEY is not set; email cannot be sent.');
      }
      this.logger.log(
        `[local email] to=${message.to} subject="${message.subject}"\n${message.text}`,
      );
      return;
    }
    const { error } = await this.resend.emails.send({
      from: this.email.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      ...(this.email.replyTo ? { replyTo: this.email.replyTo } : {}),
    });
    if (error) {
      throw new Error(`Resend rejected the email: ${error.name}`);
    }
  }

  /**
   * Sends without making the caller wait. Used where response time must not
   * reveal whether an account exists. Failures are logged, never thrown.
   */
  sendInBackground(message: EmailMessage): void {
    this.send(message).catch((error: unknown) => {
      this.logger.error(
        `Email "${message.subject}" could not be sent`,
        error instanceof Error ? error.stack : String(error),
      );
    });
  }
}
