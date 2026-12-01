import { Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { appConfig } from '../../config/app.config';
import { EmailService, type EmailMessage } from './email.service';

const sendMock = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({ emails: { send: sendMock } })),
}));

const message: EmailMessage = {
  to: 'ada@studipod.com',
  subject: 'Hello',
  text: 'Body',
  html: '<p>Body</p>',
};

function service(apiKey: string, environment: string, replyTo = ''): EmailService {
  return new EmailService(
    {
      resendApiKey: apiKey,
      resendWebhookSecret: '',
      from: 'Studipod <no-reply@studipod.com>',
      replyTo,
    },
    { environment } as ConfigType<typeof appConfig>,
  );
}

describe('EmailService', () => {
  let logSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    sendMock.mockReset();
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('writes messages to the log locally when no Resend key is set', async () => {
    await service('', 'development').send(message);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('to=ada@studipod.com'));
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('refuses to silently drop email in staging or production without a key', async () => {
    await expect(service('', 'production').send(message)).rejects.toThrow(
      'RESEND_API_KEY is not set',
    );
  });

  it('sends through Resend with the configured sender and reply-to', async () => {
    sendMock.mockResolvedValue({ data: { id: 'email-1' }, error: null });
    await service('re_test', 'production', 'support@studipod.com').send(message);
    expect(sendMock).toHaveBeenCalledWith({
      from: 'Studipod <no-reply@studipod.com>',
      to: 'ada@studipod.com',
      subject: 'Hello',
      text: 'Body',
      html: '<p>Body</p>',
      replyTo: 'support@studipod.com',
    });
  });

  it('reports provider rejections without leaking the message', async () => {
    sendMock.mockResolvedValue({ data: null, error: { name: 'validation_error', message: 'bad' } });
    await expect(service('re_test', 'production').send(message)).rejects.toThrow(
      'Resend rejected the email: validation_error',
    );
  });

  it('logs background failures instead of throwing', async () => {
    sendMock.mockRejectedValue(new Error('network down'));
    service('re_test', 'production').sendInBackground(message);
    await new Promise((resolve) => setImmediate(resolve));
    expect(errorSpy).toHaveBeenCalledWith('Email "Hello" could not be sent', expect.any(String));
  });
});
