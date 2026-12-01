import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import type { authConfig } from '../../../config/auth.config';
import { BreachedPasswordChecker } from './breached-password.checker';

const checker = new BreachedPasswordChecker({ breachedPasswordCheckEnabled: true } as ConfigType<
  typeof authConfig
>);

function sha1(value: string): string {
  return createHash('sha1').update(value).digest('hex').toUpperCase();
}

describe('BreachedPasswordChecker', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    fetchSpy = jest.spyOn(globalThis, 'fetch');
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('sends only the first five hash characters and detects a listed suffix', async () => {
    const digest = sha1('password123456');
    fetchSpy.mockResolvedValue(new Response(`${digest.slice(5)}:42\r\nAAAA:0`, { status: 200 }));

    await expect(checker.isBreached('password123456')).resolves.toBe(true);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`);
    expect(url).not.toContain(digest.slice(5));
    expect(init.headers).toMatchObject({ 'Add-Padding': 'true' });
  });

  it('treats an unlisted password as safe', async () => {
    fetchSpy.mockResolvedValue(new Response('ABCDEF:3', { status: 200 }));
    await expect(checker.isBreached('copper-meadow-signal')).resolves.toBe(false);
  });

  it('skips the check when the service fails or is unreachable', async () => {
    fetchSpy.mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(checker.isBreached('anything-at-all')).resolves.toBe(false);
    fetchSpy.mockRejectedValueOnce(new Error('timeout'));
    await expect(checker.isBreached('anything-at-all')).resolves.toBe(false);
  });
});
