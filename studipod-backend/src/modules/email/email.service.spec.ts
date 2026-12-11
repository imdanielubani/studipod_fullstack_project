import { Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { appConfig } from '../../config/app.config';
import { type EmailProvider, resolveEmailProvider } from '../../config/email.config';
import { EmailService, findEmailConfigProblems, type EmailMessage } from './email.service';

const resendSend = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({ emails: { send: resendSend } })),
}));

const smtpSendMail = jest.fn();
const smtpVerify = jest.fn();
const smtpClose = jest.fn();
const createTransport = jest.fn();
jest.mock('nodemailer', () => ({
  createTransport: (...args: unknown[]): unknown => {
    createTransport(...args);
    return { sendMail: smtpSendMail, verify: smtpVerify, close: smtpClose };
  },
}));

const message: EmailMessage = {
  to: 'ada@studipod.com',
  subject: 'Hello',
  text: 'Body',
  html: '<p>Body</p>',
};

interface Overrides {
  provider?: EmailProvider;
  resendApiKey?: string;
  replyTo?: string;
  smtp?: Partial<{ host: string; port: number; secure: boolean; user: string; password: string }>;
}

function settings(overrides: Overrides = {}) {
  return {
    provider: overrides.provider ?? 'log',
    from: 'Studipod <no-reply@studipod.com>',
    replyTo: overrides.replyTo ?? '',
    brand: {
      productName: 'StudiPod',
      assetsUrl: 'https://cdn.test',
      logoUrl: 'https://cdn.test/logo.png',
      logoOnDarkUrl: 'https://cdn.test/logo-reverse.png',
      supportEmail: '',
    },
    resendApiKey: overrides.resendApiKey ?? '',
    resendWebhookSecret: '',
    smtp: {
      host: 'smtp.hostinger.com',
      port: 465,
      secure: true,
      user: 'no-reply@studipod.com',
      password: 'mailbox-password',
      ...overrides.smtp,
    },
  };
}

function service(overrides: Overrides, environment = 'production'): EmailService {
  return new EmailService(settings(overrides), { environment } as ConfigType<typeof appConfig>);
}

describe('email provider selection', () => {
  it('prefers an explicit provider, then SMTP, then Resend, then the log', () => {
    expect(resolveEmailProvider('resend', 'smtp.hostinger.com', 're_x')).toBe('resend');
    expect(resolveEmailProvider('', 'smtp.hostinger.com', 're_x')).toBe('smtp');
    expect(resolveEmailProvider('', '', 're_x')).toBe('resend');
    expect(resolveEmailProvider('', '', '')).toBe('log');
    expect(() => resolveEmailProvider('mailgun', '', '')).toThrow('EMAIL_PROVIDER must be one of');
  });

  it('reports missing settings for the chosen provider', () => {
    expect(
      findEmailConfigProblems(settings({ provider: 'smtp', smtp: { password: '' } }), 'production'),
    ).toEqual(['SMTP_PASSWORD is not set']);
    expect(findEmailConfigProblems(settings({ provider: 'resend' }), 'production')).toEqual([
      'RESEND_API_KEY is not set',
    ]);
    expect(findEmailConfigProblems(settings({ provider: 'log' }), 'development')).toEqual([]);
    expect(findEmailConfigProblems(settings({ provider: 'log' }), 'production')).toHaveLength(1);
  });

  it('refuses to start with an incomplete configuration', () => {
    expect(() => service({ provider: 'log' }, 'staging')).toThrow('Invalid email configuration');
  });
});

describe('EmailService', () => {
  let logSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('connects to SMTP over TLS with the mailbox login', () => {
    service({ provider: 'smtp' });
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.hostinger.com',
        port: 465,
        secure: true,
        requireTLS: false,
        auth: { user: 'no-reply@studipod.com', pass: 'mailbox-password' },
        tls: { minVersion: 'TLSv1.2' },
      }),
    );
  });

  it('requires STARTTLS on port 587', () => {
    service({ provider: 'smtp', smtp: { port: 587, secure: false } });
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ port: 587, secure: false, requireTLS: true }),
    );
  });

  it('sends through SMTP with the sender and reply-to', async () => {
    smtpSendMail.mockResolvedValue({ messageId: '<1@studipod.com>' });
    await service({ provider: 'smtp', replyTo: 'support@studipod.com' }).send(message);
    expect(smtpSendMail).toHaveBeenCalledWith({
      from: 'Studipod <no-reply@studipod.com>',
      to: 'ada@studipod.com',
      subject: 'Hello',
      text: 'Body',
      html: '<p>Body</p>',
      replyTo: 'support@studipod.com',
    });
    expect(resendSend).not.toHaveBeenCalled();
  });

  it('checks the SMTP login at start-up without failing the app, and closes on shutdown', async () => {
    const smtp = service({ provider: 'smtp' });
    smtpVerify.mockResolvedValueOnce(true);
    await smtp.onModuleInit();
    expect(logSpy).toHaveBeenCalledWith('SMTP ready (smtp.hostinger.com:465)');

    smtpVerify.mockRejectedValueOnce(
      Object.assign(new Error('Invalid login: 535 auth failed\nmore'), { code: 'EAUTH' }),
    );
    await expect(smtp.onModuleInit()).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(
      'SMTP check failed for smtp.hostinger.com:465: Invalid login: 535 auth failed [EAUTH]',
    );

    smtp.onModuleDestroy();
    expect(smtpClose).toHaveBeenCalled();
  });

  it('sends through Resend when selected', async () => {
    resendSend.mockResolvedValue({ data: { id: 'email-1' }, error: null });
    await service({ provider: 'resend', resendApiKey: 're_test' }).send(message);
    expect(resendSend).toHaveBeenCalledWith(expect.objectContaining({ to: 'ada@studipod.com' }));
    expect(smtpSendMail).not.toHaveBeenCalled();
  });

  it('reports Resend rejections without leaking the message', async () => {
    resendSend.mockResolvedValue({
      data: null,
      error: { name: 'validation_error', message: 'bad' },
    });
    await expect(
      service({ provider: 'resend', resendApiKey: 're_test' }).send(message),
    ).rejects.toThrow('Resend rejected the email: validation_error');
  });

  it('writes messages to the log locally', async () => {
    await service({ provider: 'log' }, 'development').send(message);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('to=ada@studipod.com'));
    expect(smtpSendMail).not.toHaveBeenCalled();
    await expect(
      service({ provider: 'log' }, 'development').onModuleInit(),
    ).resolves.toBeUndefined();
  });

  it('logs background failures instead of throwing', async () => {
    smtpSendMail.mockRejectedValue(new Error('Connection timeout'));
    service({ provider: 'smtp' }).sendInBackground(message);
    await new Promise((resolve) => setImmediate(resolve));
    expect(errorSpy).toHaveBeenCalledWith('Email "Hello" could not be sent: Connection timeout');
  });
});
