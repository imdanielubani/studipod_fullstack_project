import type { LightMyRequestResponse } from 'fastify';
import { CandidateAuthEmails } from '../../src/gateway/candidate-auth/candidate-auth.emails';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

const AUTH = '/api/v1/auth';
const REFRESH_COOKIE = 'studipod_refresh';
const EMAIL = 'amara.okafor@example.com';
const PASSWORD = 'Harbour#Lantern92';
const NEW_PASSWORD = 'Copper!Meadow47';

let t: TestApp;

interface CallOptions {
  readonly body?: Record<string, unknown>;
  readonly cookie?: string;
  readonly bearer?: string;
  readonly fromWebapp?: boolean;
}

function call(path: string, options: CallOptions = {}): Promise<LightMyRequestResponse> {
  const headers: Record<string, string> = {};
  if (options.fromWebapp !== false) {
    headers.origin = WEBAPP_ORIGIN;
    headers['x-request-id'] = `e2e-${Math.random().toString(36).slice(2, 10)}`;
  }
  if (options.cookie) headers.cookie = `${REFRESH_COOKIE}=${options.cookie}`;
  if (options.bearer) headers.authorization = `Bearer ${options.bearer}`;
  return t.app.inject({
    method: 'POST',
    url: `${AUTH}/${path}`,
    headers,
    ...(options.body ? { payload: options.body } : {}),
  });
}

function setCookie(response: LightMyRequestResponse): { value: string; raw: string } | null {
  const header = response.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header : header ? [String(header)] : [];
  const raw = cookies.find((cookie) => cookie.startsWith(`${REFRESH_COOKIE}=`));
  if (!raw) return null;
  return { value: raw.slice(REFRESH_COOKIE.length + 1).split(';')[0] ?? '', raw };
}

interface ErrorBody {
  error: { code: string; meta?: Record<string, unknown>; details?: { field: string }[] };
}
interface SessionBody {
  data: {
    accessToken: string;
    candidate: { id: string; email: string; emailVerified: boolean; onboardingCompleted: boolean };
  };
}

const error = (response: LightMyRequestResponse) => response.json<ErrorBody>().error;

/** Emails are rendered and sent in the background; wait for them. */
async function emailsTo(address: string, count = 1): Promise<{ subject: string; text: string }[]> {
  for (let tries = 0; tries < 100; tries += 1) {
    const sent = t.email.to(address);
    if (sent.length >= count) return sent;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Expected ${count} email(s) to ${address}`);
}

async function latestCode(address: string, count = 1): Promise<string> {
  const sent = await emailsTo(address, count);
  const code = /verification code is (\d{6})/.exec(sent.at(-1)?.text ?? '')?.[1];
  if (!code) throw new Error('No verification code in the email');
  return code;
}

async function signUp(): Promise<{ accessToken: string; cookie: string; userId: string }> {
  const response = await call('sign-up', {
    body: {
      firstName: 'Amara',
      lastName: 'Okafor',
      email: EMAIL,
      password: PASSWORD,
      acceptedTerms: true,
    },
  });
  expect(response.statusCode).toBe(201);
  const { data } = response.json<SessionBody>();
  return {
    accessToken: data.accessToken,
    cookie: setCookie(response)?.value ?? '',
    userId: data.candidate.id,
  };
}

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);

afterAll(async () => {
  await t.app.close();
});

beforeEach(async () => {
  await resetState(t);
});

describe('sign up', () => {
  it('creates an unverified account, logs in and emails a verification code', async () => {
    const response = await call('sign-up', {
      body: {
        firstName: ' Amara ',
        lastName: 'Okafor',
        email: '  Amara.Okafor@Example.com ',
        password: PASSWORD,
        acceptedTerms: true,
      },
    });
    expect(response.statusCode).toBe(201);
    const { data } = response.json<SessionBody>();
    expect(data.candidate).toMatchObject({
      email: EMAIL,
      emailVerified: false,
      onboardingCompleted: false,
      homeIntroSeen: false,
    });
    expect(setCookie(response)?.raw).toMatch(/Max-Age=2592000/);

    const user = await t.prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(user.firstName).toBe('Amara');
    expect(user.termsAcceptedAt).not.toBeNull();
    expect(user.passwordHash).not.toContain(PASSWORD);
    expect(await latestCode(EMAIL)).toMatch(/^\d{6}$/);
    expect((await emailsTo(EMAIL))[0]?.text).toContain('http://localhost:3100/verify-email');
  });

  it('still signs up when the verification email cannot be prepared', async () => {
    const emails = t.app.get(CandidateAuthEmails);
    const spy = jest
      .spyOn(emails, 'verificationCode')
      .mockRejectedValueOnce(new Error('template failed'));
    try {
      const { accessToken } = await signUp();
      expect(accessToken).toBeTruthy();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(t.email.to(EMAIL)).toHaveLength(0);
    } finally {
      spy.mockRestore();
    }
    // The API is still up.
    expect((await call('log-out', { body: {} })).statusCode).toBe(204);
  });

  it('reports an email that already has an account, whatever its case', async () => {
    await signUp();
    const again = await call('sign-up', {
      body: {
        firstName: 'A',
        lastName: 'O',
        email: 'AMARA.OKAFOR@example.com',
        password: PASSWORD,
        acceptedTerms: true,
      },
    });
    expect(again.statusCode).toBe(409);
    expect(error(again).code).toBe('EMAIL_ALREADY_REGISTERED');
  });

  it.each([
    ['too short', 'Ab#1'],
    ['no letter', '12345678#'],
    ['no number', 'Password#'],
    ['no special character', 'Password123'],
  ])('refuses a password with %s', async (_, password) => {
    const response = await call('sign-up', {
      body: { firstName: 'A', lastName: 'O', email: EMAIL, password, acceptedTerms: true },
    });
    expect(response.statusCode).toBe(400);
    expect(error(response).code).toBe('VALIDATION_FAILED');
    expect(error(response).details?.[0]?.field).toBe('password');
  });

  it('applies the same rule as the webapp: superscripts count as special, not as numbers', async () => {
    const response = await call('sign-up', {
      body: {
        firstName: 'A',
        lastName: 'O',
        email: EMAIL,
        password: 'Abcdefg1²',
        acceptedTerms: true,
      },
    });
    expect(response.statusCode).toBe(201);
  });

  it('requires accepted terms and a request from the webapp', async () => {
    const noTerms = await call('sign-up', {
      body: {
        firstName: 'A',
        lastName: 'O',
        email: EMAIL,
        password: PASSWORD,
        acceptedTerms: false,
      },
    });
    expect(noTerms.statusCode).toBe(400);
    const crossSite = await call('sign-up', {
      fromWebapp: false,
      body: {
        firstName: 'A',
        lastName: 'O',
        email: EMAIL,
        password: PASSWORD,
        acceptedTerms: true,
      },
    });
    expect(crossSite.statusCode).toBe(403);
    expect(await t.prisma.user.count()).toBe(0);
  });
});

describe('log in', () => {
  it('logs in, with a 30-day or browser-session cookie depending on "Keep me logged in"', async () => {
    await signUp();
    const remembered = await call('log-in', {
      body: { email: 'Amara.Okafor@example.com', password: PASSWORD, remember: true },
    });
    expect(remembered.statusCode).toBe(200);
    expect(setCookie(remembered)?.raw).toMatch(/Max-Age=2592000/);

    const sessionOnly = await call('log-in', {
      body: { email: EMAIL, password: PASSWORD, remember: false },
    });
    expect(sessionOnly.statusCode).toBe(200);
    expect(setCookie(sessionOnly)?.raw).not.toMatch(/Max-Age|Expires/);
    // The refresh keeps the browser-session cookie.
    const refreshed = await call('refresh', { cookie: setCookie(sessionOnly)?.value });
    expect(setCookie(refreshed)?.raw).not.toMatch(/Max-Age|Expires/);
  });

  it('answers unknown emails like wrong passwords, then pauses after 5 tries', async () => {
    await signUp();
    const unknown = await call('log-in', {
      body: { email: 'nobody@example.com', password: PASSWORD, remember: true },
    });
    expect(unknown.statusCode).toBe(401);
    expect(error(unknown)).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      meta: { attemptsRemaining: 4 },
    });

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const wrong = await call('log-in', {
        body: { email: EMAIL, password: 'Wrong#pass1', remember: true },
      });
      expect(error(wrong)).toMatchObject({ meta: { attemptsRemaining: 5 - attempt } });
    }
    const fifth = await call('log-in', {
      body: { email: EMAIL, password: 'Wrong#pass1', remember: true },
    });
    expect(fifth.statusCode).toBe(429);
    expect(error(fifth).code).toBe('ACCOUNT_LOCKED');
    expect(typeof error(fifth).meta?.lockedUntil).toBe('string');

    const correctButPaused = await call('log-in', {
      body: { email: EMAIL, password: PASSWORD, remember: true },
    });
    expect(error(correctButPaused).code).toBe('ACCOUNT_LOCKED');
  });

  it('tells a suspended candidate only after the right password', async () => {
    const { userId } = await signUp();
    await t.prisma.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });
    const wrong = await call('log-in', {
      body: { email: EMAIL, password: 'Wrong#pass1', remember: true },
    });
    expect(error(wrong).code).toBe('INVALID_CREDENTIALS');
    const right = await call('log-in', {
      body: { email: EMAIL, password: PASSWORD, remember: true },
    });
    expect(right.statusCode).toBe(403);
    expect(error(right).code).toBe('ACCOUNT_SUSPENDED');
  });
});

describe('email verification', () => {
  it('verifies with the emailed code', async () => {
    const { accessToken } = await signUp();
    const code = await latestCode(EMAIL);
    const response = await call('email/verify', { bearer: accessToken, body: { code } });
    expect(response.statusCode).toBe(200);
    expect(response.json<{ data: { emailVerified: boolean } }>().data.emailVerified).toBe(true);

    const resend = await call('email/resend', { bearer: accessToken });
    expect(error(resend).code).toBe('EMAIL_ALREADY_VERIFIED');
  });

  it('needs a candidate access token (an admin or missing token is refused)', async () => {
    const response = await call('email/verify', { body: { code: '123456' } });
    expect(response.statusCode).toBe(401);
    const forged = await call('email/verify', { bearer: 'not.a.jwt', body: { code: '123456' } });
    expect(forged.statusCode).toBe(401);
  });

  it('counts wrong codes, then makes the candidate wait 10 minutes', async () => {
    const { accessToken } = await signUp();
    const code = await latestCode(EMAIL);
    const wrongCode = code === '000000' ? '111111' : '000000';
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const wrong = await call('email/verify', { bearer: accessToken, body: { code: wrongCode } });
      expect(wrong.statusCode).toBe(400);
      expect(error(wrong)).toMatchObject({
        code: 'CODE_INCORRECT',
        meta: { attemptsRemaining: 5 - attempt },
      });
    }
    const fifth = await call('email/verify', { bearer: accessToken, body: { code: wrongCode } });
    expect(fifth.statusCode).toBe(429);
    expect(error(fifth).code).toBe('CODE_ATTEMPTS_EXCEEDED');
    // Even the right code waits, and a new code does not lift the wait.
    const right = await call('email/verify', { bearer: accessToken, body: { code } });
    expect(error(right).code).toBe('CODE_ATTEMPTS_EXCEEDED');
  });

  it('gives parallel guesses no more than five tries', async () => {
    const { accessToken } = await signUp();
    const code = await latestCode(EMAIL);
    const wrongCode = code === '000000' ? '111111' : '000000';
    const responses = await Promise.all(
      Array.from({ length: 12 }, () =>
        call('email/verify', { bearer: accessToken, body: { code: wrongCode } }),
      ),
    );
    const incorrect = responses.filter((r) => error(r).code === 'CODE_INCORRECT').length;
    expect(incorrect).toBeLessThanOrEqual(4);
    expect(
      responses.every((r) => ['CODE_INCORRECT', 'CODE_ATTEMPTS_EXCEEDED'].includes(error(r).code)),
    ).toBe(true);
  });

  it('resends once a minute, and only the newest code works', async () => {
    const { accessToken, userId } = await signUp();
    const first = await latestCode(EMAIL);
    const tooSoon = await call('email/resend', { bearer: accessToken });
    expect(tooSoon.statusCode).toBe(429);
    expect(error(tooSoon).code).toBe('RESEND_TOO_SOON');
    expect(typeof error(tooSoon).meta?.resendAvailableAt).toBe('string');

    await t.prisma.userEmailVerification.update({
      where: { userId },
      data: { sentAt: new Date(Date.now() - 61_000) },
    });
    const resent = await call('email/resend', { bearer: accessToken });
    expect(resent.statusCode).toBe(200);
    const second = await latestCode(EMAIL, 2);
    if (second !== first) {
      const old = await call('email/verify', { bearer: accessToken, body: { code: first } });
      expect(error(old).code).toBe('CODE_INCORRECT');
    }
    const ok = await call('email/verify', { bearer: accessToken, body: { code: second } });
    expect(ok.statusCode).toBe(200);
  });

  it('reports an expired code', async () => {
    const { accessToken, userId } = await signUp();
    const code = await latestCode(EMAIL);
    await t.prisma.userEmailVerification.update({
      where: { userId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const response = await call('email/verify', { bearer: accessToken, body: { code } });
    expect(error(response)).toMatchObject({ code: 'CODE_INCORRECT', meta: { reason: 'EXPIRED' } });
  });
});

describe('log out', () => {
  it('ends this session only, or every session with allDevices', async () => {
    const first = await signUp();
    const second = await call('log-in', {
      body: { email: EMAIL, password: PASSWORD, remember: true },
    });
    const secondCookie = setCookie(second)?.value ?? '';

    const out = await call('log-out', { cookie: first.cookie, body: {} });
    expect(out.statusCode).toBe(204);
    expect(setCookie(out)?.raw).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);
    expect((await call('refresh', { cookie: first.cookie })).statusCode).toBe(401);
    expect((await call('email/resend', { bearer: first.accessToken })).statusCode).toBe(401);
    const stillIn = await call('refresh', { cookie: secondCookie });
    expect(stillIn.statusCode).toBe(200);

    const third = await call('log-in', {
      body: { email: EMAIL, password: PASSWORD, remember: true },
    });
    const everywhere = await call('log-out', {
      bearer: third.json<SessionBody>().data.accessToken,
      body: { allDevices: true },
    });
    expect(everywhere.statusCode).toBe(204);
    expect((await call('refresh', { cookie: setCookie(stillIn)?.value })).statusCode).toBe(401);
    expect(await t.prisma.userSession.count({ where: { revokedAt: null } })).toBe(0);
  });

  it('does not let a token of an ended session log out other devices', async () => {
    const first = await signUp();
    await call('log-out', { cookie: first.cookie, body: {} });
    const second = await call('log-in', {
      body: { email: EMAIL, password: PASSWORD, remember: true },
    });
    await call('log-out', { bearer: first.accessToken, body: { allDevices: true } });
    expect((await call('refresh', { cookie: setCookie(second)?.value })).statusCode).toBe(200);
  });

  it('succeeds when already logged out', async () => {
    expect((await call('log-out', { body: {} })).statusCode).toBe(204);
  });
});

describe('password reset', () => {
  it('resets with a single-use link and logs out every device by default', async () => {
    const { cookie } = await signUp();
    const forgot = await call('password/forgot', { body: { email: ' AMARA.okafor@example.com ' } });
    expect(forgot.statusCode).toBe(202);
    const sent = await emailsTo(EMAIL, 2);
    const resetEmail = sent.find((message) => message.subject === 'Reset your StudiPod password');
    const token = /token=([A-Za-z0-9_-]+)/.exec(resetEmail?.text ?? '')?.[1] ?? '';
    expect(resetEmail?.text).toContain('http://localhost:3100/reset-password?token=');

    const valid = await call('password/reset/validate', { body: { token } });
    expect(valid.json<{ data: { email: string } }>().data.email).toBe(EMAIL);

    const weak = await call('password/reset', {
      body: { token, password: 'weak', logOutOtherDevices: true },
    });
    expect(weak.statusCode).toBe(400);

    const reset = await call('password/reset', {
      body: { token, password: NEW_PASSWORD, logOutOtherDevices: true },
    });
    expect(reset.statusCode).toBe(204);
    expect((await call('refresh', { cookie })).statusCode).toBe(401);
    expect(
      (await call('log-in', { body: { email: EMAIL, password: PASSWORD, remember: true } }))
        .statusCode,
    ).toBe(401);
    expect(
      (await call('log-in', { body: { email: EMAIL, password: NEW_PASSWORD, remember: true } }))
        .statusCode,
    ).toBe(200);

    const reused = await call('password/reset', {
      body: { token, password: 'Another#Pass9', logOutOtherDevices: true },
    });
    expect(reused.statusCode).toBe(410);
    expect(error(reused).code).toBe('RESET_LINK_INVALID');
    const changedNotice = await emailsTo(EMAIL, 3);
    expect(changedNotice.some((m) => m.subject === 'Your StudiPod password was changed')).toBe(
      true,
    );
  });

  it('keeps other devices of a verified account logged in when asked', async () => {
    const { accessToken, cookie, userId } = await signUp();
    const code = await latestCode(EMAIL);
    expect((await call('email/verify', { bearer: accessToken, body: { code } })).statusCode).toBe(
      200,
    );
    await call('password/forgot', { body: { email: EMAIL } });
    await emailsTo(EMAIL, 2);
    const token = t.email.lastLinkTokenFor(EMAIL);
    await call('password/reset', {
      body: { token, password: NEW_PASSWORD, logOutOtherDevices: false },
    });
    expect((await call('refresh', { cookie })).statusCode).toBe(200);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.passwordChangedAt).toBeInstanceOf(Date);
  });

  it('verifies the email and ends every session of an unverified account (squatting)', async () => {
    // Someone else signed up with this address; the owner resets the password from the link.
    const squatter = await signUp();
    await call('password/forgot', { body: { email: EMAIL } });
    await emailsTo(EMAIL, 2);
    const token = t.email.lastLinkTokenFor(EMAIL);
    const reset = await call('password/reset', {
      body: { token, password: NEW_PASSWORD, logOutOtherDevices: false },
    });
    expect(reset.statusCode).toBe(204);
    expect((await call('refresh', { cookie: squatter.cookie })).statusCode).toBe(401);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { id: squatter.userId } });
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await t.prisma.userEmailVerification.count()).toBe(0);
  });

  it('answers 202 for unknown emails without sending anything', async () => {
    const response = await call('password/forgot', { body: { email: 'nobody@example.com' } });
    expect(response.statusCode).toBe(202);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(t.email.to('nobody@example.com')).toHaveLength(0);
  });

  it('rejects unknown and expired links', async () => {
    await signUp();
    expect((await call('password/reset/validate', { body: { token: 'nope' } })).statusCode).toBe(
      410,
    );
    await call('password/forgot', { body: { email: EMAIL } });
    await emailsTo(EMAIL, 2);
    const token = t.email.lastLinkTokenFor(EMAIL);
    await t.prisma.userPasswordResetToken.updateMany({
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await call('password/reset/validate', { body: { token } })).statusCode).toBe(410);
    const reset = await call('password/reset', {
      body: { token, password: NEW_PASSWORD, logOutOtherDevices: true },
    });
    expect(reset.statusCode).toBe(410);
  });
});

describe('delete account', () => {
  it('needs the right password, then deletes everything', async () => {
    const { accessToken, cookie, userId } = await signUp();
    const wrong = await call('account/delete', {
      bearer: accessToken,
      body: { password: 'Wrong#pass1' },
    });
    expect(wrong.statusCode).toBe(403);
    expect(error(wrong).code).toBe('PASSWORD_INCORRECT');

    const deleted = await call('account/delete', {
      bearer: accessToken,
      body: { password: PASSWORD },
    });
    expect(deleted.statusCode).toBe(204);
    expect(await t.prisma.user.findUnique({ where: { id: userId } })).toBeNull();
    expect(await t.prisma.userSession.count()).toBe(0);
    expect((await call('refresh', { cookie })).statusCode).toBe(401);
    expect(
      (await call('log-in', { body: { email: EMAIL, password: PASSWORD, remember: true } }))
        .statusCode,
    ).toBe(401);
  });

  it('needs an access token', async () => {
    const response = await call('account/delete', { body: { password: PASSWORD } });
    expect(response.statusCode).toBe(401);
  });
});
