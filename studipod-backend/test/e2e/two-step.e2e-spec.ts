import type { LightMyRequestResponse } from 'fastify';
import { totpAt, totpStep } from '../../src/modules/authentication/two-step/totp';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

// Two-step verification for candidates: Settings › Password & security (src/gateway/two-step),
// the code step of logging in (password, Google and Apple), and the administrator reset.

const API = '/api/v1';
const EMAIL = 'amara.okafor@example.com';
const PASSWORD = 'Harbour#Lantern92';
const NEW_PASSWORD = 'Copper!Meadow47';
const ADMIN = 'grace.hopper@studipod.com';
const ADMIN_PASSWORD = 'violet-harbour-lantern-92';

let t: TestApp;

function call(
  method: 'GET' | 'POST',
  path: string,
  token?: string,
  body?: Record<string, unknown>,
  origin = WEBAPP_ORIGIN,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{ error: { code: string; meta?: Record<string, unknown> } }>().error;
const subjects = () => t.email.to(EMAIL).map((message) => message.subject);

/** Emails are rendered and sent in the background; wait until one with this subject is out. */
async function sentSubjects(subject: string): Promise<string[]> {
  for (let tries = 0; tries < 100 && !subjects().includes(subject); tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return subjects();
}

interface Challenge {
  twoStepRequired: true;
  challengeToken: string;
  expiresAt: string;
}

async function candidate(options: { password?: boolean } = {}): Promise<string> {
  const user = await t.prisma.user.create({
    data: {
      email: EMAIL,
      firstName: 'Amara',
      lastName: 'Okafor',
      emailVerifiedAt: new Date(),
      passwordHash: options.password === false ? null : await t.hasher.hash(PASSWORD),
    },
  });
  return user.id;
}

async function logIn(password = PASSWORD, remember = true): Promise<LightMyRequestResponse> {
  return call('POST', '/auth/log-in', undefined, { email: EMAIL, password, remember });
}

async function accessToken(): Promise<string> {
  const response = await logIn();
  expect(response.statusCode).toBe(200);
  return data<{ accessToken: string }>(response).accessToken;
}

/**
 * A code from the app that hasn't been used yet. Each code works once (its 30-second step is
 * recorded), so before every use the recorded step is moved back, as if half a minute passed.
 */
async function freshCode(userId: string, secret: string): Promise<string> {
  await t.prisma.userTwoStep.updateMany({
    where: { userId, lastUsedStep: { not: null } },
    data: { lastUsedStep: totpStep(new Date()) - 2 },
  });
  return totpAt(secret, new Date());
}

/** Turns two-step on through the API; returns the secret and the recovery codes. */
async function turnOn(
  userId: string,
  token: string,
): Promise<{ secret: string; recoveryCodes: string[] }> {
  const setup = await call('POST', '/account/two-step/setup', token);
  expect(setup.statusCode).toBe(200);
  const { secret } = data<{ secret: string }>(setup);
  const confirmed = await call('POST', '/account/two-step/setup/confirm', token, {
    code: await freshCode(userId, secret),
  });
  expect(confirmed.statusCode).toBe(200);
  return { secret, recoveryCodes: data<{ recoveryCodes: string[] }>(confirmed).recoveryCodes };
}

async function challenge(): Promise<string> {
  const response = await logIn();
  expect(response.statusCode).toBe(200);
  const body = data<Challenge>(response);
  expect(body.twoStepRequired).toBe(true);
  return body.challengeToken;
}

const verify = (challengeToken: string, factor: Record<string, string>) =>
  call('POST', '/auth/two-step/verify', undefined, { challengeToken, ...factor });

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);

afterAll(async () => {
  await t.app.close();
});

beforeEach(async () => {
  await resetState(t);
});

describe('Settings › two-step set-up', () => {
  it('turns on with the first code from the app and shows ten recovery codes once', async () => {
    const id = await candidate();
    const token = await accessToken();
    expect(data(await call('GET', '/account/two-step', token))).toEqual({
      enabled: false,
      enabledAt: null,
      recoveryCodesLeft: 0,
    });

    const setup = await call('POST', '/account/two-step/setup', token);
    const view = data<{ secret: string; otpauthUri: string; expiresAt: string }>(setup);
    expect(view.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(view.otpauthUri).toBe(
      `otpauth://totp/StudiPod:amara.okafor%40example.com?secret=${view.secret}&issuer=StudiPod&algorithm=SHA1&digits=6&period=30`,
    );

    const { recoveryCodes } = await turnOn(id, token);
    expect(recoveryCodes).toHaveLength(10);
    const status = data<{ enabled: boolean; recoveryCodesLeft: number }>(
      await call('GET', '/account/two-step', token),
    );
    expect(status).toMatchObject({ enabled: true, recoveryCodesLeft: 10 });

    // Encrypted at rest; recovery codes only as digests.
    const row = await t.prisma.userTwoStep.findUniqueOrThrow({ where: { userId: id } });
    expect(row.secret).toMatch(/^v1\./);
    expect(JSON.stringify(row)).not.toContain(view.secret);
    const stored = await t.prisma.userRecoveryCode.findMany({ where: { userId: id } });
    expect(stored.map((code) => code.codeDigest).join()).not.toContain(
      (recoveryCodes[0] ?? '').replace('-', ''),
    );
    expect(await sentSubjects('Two-step verification is on')).toContain(
      'Two-step verification is on',
    );
    expect(
      await t.prisma.auditLog.count({ where: { action: 'candidate.account.two_step_enabled' } }),
    ).toBe(1);
  });

  it('refuses a wrong code, a missing set-up and re-enrolling while on', async () => {
    const id = await candidate();
    const token = await accessToken();
    const early = await call('POST', '/account/two-step/setup/confirm', token, { code: '123456' });
    expect(early.statusCode).toBe(410);
    expect(errorOf(early).code).toBe('TWO_STEP_SETUP_EXPIRED');

    const { secret } = data<{ secret: string }>(
      await call('POST', '/account/two-step/setup', token),
    );
    const right = totpAt(secret, new Date());
    const wrong = await call('POST', '/account/two-step/setup/confirm', token, {
      code: right === '000000' ? '111111' : '000000',
    });
    expect(wrong.statusCode).toBe(400);
    expect(errorOf(wrong)).toMatchObject({
      code: 'TWO_STEP_CODE_INCORRECT',
      meta: { attemptsRemaining: 4 },
    });

    await turnOn(id, token);
    const again = await call('POST', '/account/two-step/setup', token);
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('TWO_STEP_ALREADY_ON');
  });

  it('needs the access token and a trusted origin', async () => {
    await candidate();
    const token = await accessToken();
    expect((await call('GET', '/account/two-step')).statusCode).toBe(401);
    const foreign = await call(
      'POST',
      '/account/two-step/setup',
      token,
      undefined,
      'https://evil.test',
    );
    expect(foreign.statusCode).toBe(403);
  });
});

describe('Logging in with two-step on', () => {
  it('answers a challenge, then the code starts the session exactly as log in does', async () => {
    const id = await candidate();
    const { secret } = await turnOn(id, await accessToken());

    const response = await logIn(PASSWORD, false);
    expect(response.statusCode).toBe(200);
    expect(response.headers['set-cookie']).toBeUndefined();
    const body = data<Challenge & { accessToken?: string }>(response);
    expect(body.accessToken).toBeUndefined();

    const verified = await verify(body.challengeToken, { code: await freshCode(id, secret) });
    expect(verified.statusCode).toBe(200);
    expect(data<{ candidate: { email: string } }>(verified).candidate.email).toBe(EMAIL);
    const cookie = String(verified.headers['set-cookie']);
    expect(cookie).toContain('studipod_refresh=');
    // "Keep me logged in" was off: the cookie ends with the browser.
    expect(cookie).not.toContain('Max-Age');

    // The challenge works once.
    const again = await verify(body.challengeToken, { code: await freshCode(id, secret) });
    expect(again.statusCode).toBe(401);
    expect(errorOf(again).code).toBe('TWO_STEP_CHALLENGE_INVALID');
  });

  it('accepts each code from the app only once (replay)', async () => {
    const id = await candidate();
    const { secret } = await turnOn(id, await accessToken());
    const code = await freshCode(id, secret);
    expect((await verify(await challenge(), { code })).statusCode).toBe(200);
    const replayed = await verify(await challenge(), { code });
    expect(replayed.statusCode).toBe(400);
    expect(errorOf(replayed).code).toBe('TWO_STEP_CODE_INCORRECT');
  });

  it('accepts a recovery code once and emails how many are left', async () => {
    const id = await candidate();
    const { recoveryCodes } = await turnOn(id, await accessToken());
    const recoveryCode = (recoveryCodes[3] ?? '').toUpperCase();
    expect((await verify(await challenge(), { recoveryCode })).statusCode).toBe(200);
    expect(await sentSubjects('A recovery code was used on your StudiPod account')).toContain(
      'A recovery code was used on your StudiPod account',
    );
    expect(t.email.to(EMAIL).at(-1)?.text).toContain('You have 9 left');

    const reused = await verify(await challenge(), { recoveryCode });
    expect(reused.statusCode).toBe(400);
    expect(errorOf(reused).code).toBe('TWO_STEP_CODE_INCORRECT');
  });

  it('pauses code checks after 5 wrong codes and ends the challenge', async () => {
    const id = await candidate();
    const { secret } = await turnOn(id, await accessToken());
    const token = await challenge();
    const wrong = totpAt(secret, new Date()) === '000000' ? '111111' : '000000';
    for (let left = 4; left >= 1; left -= 1) {
      const response = await verify(token, { code: wrong });
      expect(errorOf(response)).toMatchObject({
        code: 'TWO_STEP_CODE_INCORRECT',
        meta: { attemptsRemaining: left },
      });
    }
    const locked = await verify(token, { code: wrong });
    expect(locked.statusCode).toBe(429);
    expect(errorOf(locked).code).toBe('ACCOUNT_LOCKED');
    expect(errorOf(locked).meta?.lockedUntil).toEqual(expect.any(String));

    // A new log in gets a challenge, but codes stay paused, even a right one.
    const paused = await verify(await challenge(), { code: await freshCode(id, secret) });
    expect(errorOf(paused).code).toBe('ACCOUNT_LOCKED');
    expect((await verify(token, { code: await freshCode(id, secret) })).statusCode).toBe(401);
  });

  it('needs a code or a recovery code with the challenge', async () => {
    const id = await candidate();
    await turnOn(id, await accessToken());
    const response = await verify(await challenge(), {});
    expect(errorOf(response).code).toBe('TWO_STEP_CONFIRMATION_REQUIRED');
    const bogus = await verify('not-a-challenge', { code: '123456' });
    expect(errorOf(bogus).code).toBe('TWO_STEP_CHALLENGE_INVALID');
  });

  it('protects Google and Apple log in too', async () => {
    const id = await candidate({ password: false });
    await t.prisma.userIdentity.create({
      data: {
        userId: id,
        provider: 'GOOGLE',
        providerSubject: 'google-sub-1',
        email: EMAIL,
        lastUsedAt: new Date(),
      },
    });
    const identity = {
      provider: 'google' as const,
      subject: 'google-sub-1',
      email: EMAIL,
      emailVerified: true,
      name: 'Amara Okafor',
    };
    t.google.codes.set('first', { ok: true, identity });
    const first = await call('POST', '/auth/oauth/google', undefined, { code: 'first' });
    const token = data<{ accessToken: string }>(first).accessToken;
    const { secret } = await turnOn(id, token);

    t.google.codes.set('second', { ok: true, identity });
    const second = await call('POST', '/auth/oauth/google', undefined, { code: 'second' });
    expect(second.statusCode).toBe(200);
    expect(second.headers['set-cookie']).toBeUndefined();
    const { challengeToken } = data<Challenge>(second);
    const verified = await verify(challengeToken, { code: await freshCode(id, secret) });
    expect(verified.statusCode).toBe(200);
    expect(String(verified.headers['set-cookie'])).toContain('studipod_refresh=');
  });

  it('keeps two-step on after a password reset', async () => {
    const id = await candidate();
    await turnOn(id, await accessToken());
    await call('POST', '/auth/password/forgot', undefined, { email: EMAIL });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const reset = await call('POST', '/auth/password/reset', undefined, {
      token: t.email.lastLinkTokenFor(EMAIL),
      password: NEW_PASSWORD,
      logOutOtherDevices: true,
    });
    expect(reset.statusCode).toBe(204);
    const response = await logIn(NEW_PASSWORD);
    expect(data<Challenge>(response).twoStepRequired).toBe(true);
  });
});

describe('Settings › recovery codes and turning off', () => {
  it('makes new recovery codes with the password; the old ones stop working', async () => {
    const id = await candidate();
    const token = await accessToken();
    const { recoveryCodes: old } = await turnOn(id, token);
    const none = await call('POST', '/account/two-step/recovery-codes', token, {});
    expect(errorOf(none)).toMatchObject({
      code: 'TWO_STEP_CONFIRMATION_REQUIRED',
      meta: { needs: 'code-or-password' },
    });
    const made = await call('POST', '/account/two-step/recovery-codes', token, {
      password: PASSWORD,
    });
    expect(made.statusCode).toBe(200);
    const fresh = data<{ recoveryCodes: string[] }>(made).recoveryCodes;
    expect(fresh).toHaveLength(10);
    expect(fresh).not.toContain(old[0]);
    expect(await sentSubjects('You have new StudiPod recovery codes')).toContain(
      'You have new StudiPod recovery codes',
    );
    const response = await verify(await challenge(), { recoveryCode: old[0] ?? '' });
    expect(errorOf(response).code).toBe('TWO_STEP_CODE_INCORRECT');
  });

  it('turns off with the password and a code; logging in no longer asks', async () => {
    const id = await candidate();
    const token = await accessToken();
    const { secret } = await turnOn(id, token);

    const noCode = await call('POST', '/account/two-step/disable', token, { password: PASSWORD });
    expect(errorOf(noCode).code).toBe('TWO_STEP_CONFIRMATION_REQUIRED');
    const wrongPassword = await call('POST', '/account/two-step/disable', token, {
      password: 'Nope#Nope123',
      code: await freshCode(id, secret),
    });
    expect(errorOf(wrongPassword).code).toBe('PASSWORD_INCORRECT');

    const off = await call('POST', '/account/two-step/disable', token, {
      password: PASSWORD,
      code: await freshCode(id, secret),
    });
    expect(off.statusCode).toBe(200);
    expect(data(off)).toEqual({ enabled: false, enabledAt: null, recoveryCodesLeft: 0 });
    expect(await t.prisma.userRecoveryCode.count({ where: { userId: id } })).toBe(0);
    expect(await sentSubjects('Two-step verification is off')).toContain(
      'Two-step verification is off',
    );
    expect(data<{ accessToken?: string }>(await logIn()).accessToken).toEqual(expect.any(String));

    const again = await call('POST', '/account/two-step/disable', token, {
      password: PASSWORD,
      code: '123456',
    });
    expect(errorOf(again).code).toBe('TWO_STEP_NOT_ON');
  });

  it('turns off with a recovery code instead of the app', async () => {
    const id = await candidate();
    const token = await accessToken();
    const { recoveryCodes } = await turnOn(id, token);
    const off = await call('POST', '/account/two-step/disable', token, {
      password: PASSWORD,
      recoveryCode: recoveryCodes[0] ?? '',
    });
    expect(off.statusCode).toBe(200);
  });
});

describe('Users › a profile › reset two-step', () => {
  async function adminToken(): Promise<string> {
    await seedAdministrator(t, { email: ADMIN, password: ADMIN_PASSWORD });
    const started = await call(
      'POST',
      '/admin/auth/sign-in',
      undefined,
      { email: ADMIN, password: ADMIN_PASSWORD },
      DASHBOARD_ORIGIN,
    );
    const verified = await call(
      'POST',
      '/admin/auth/sign-in/verify',
      undefined,
      {
        challengeId: data<{ challengeId: string }>(started).challengeId,
        code: t.email.lastCodeFor(ADMIN),
      },
      DASHBOARD_ORIGIN,
    );
    return data<{ accessToken: string }>(verified).accessToken;
  }

  const actionCode = () =>
    t.email
      .to(ADMIN)
      .map((message) => /to confirm .+ is (\d{6})\./.exec(message.text)?.[1])
      .filter(Boolean)
      .at(-1);

  it('shows two-step on the profile and turns it off with a reason and the emailed code', async () => {
    const id = await candidate();
    await turnOn(id, await accessToken());
    const token = await adminToken();

    const profile = await call('GET', `/admin/users/${id}`, token, undefined, DASHBOARD_ORIGIN);
    const view = data<{
      account: { twoStep: { enabled: boolean; recoveryCodesLeft: number } };
      activity: { kind: string; title: string }[];
    }>(profile);
    expect(view.account.twoStep).toMatchObject({ enabled: true, recoveryCodesLeft: 10 });
    expect(view.activity).toContainEqual(
      expect.objectContaining({ kind: 'security', title: 'Turned on two-step verification' }),
    );

    const started = await call(
      'POST',
      `/admin/users/${id}/actions`,
      token,
      { action: 'reset-two-step', reason: 'They lost their phone and proved who they are' },
      DASHBOARD_ORIGIN,
    );
    expect(started.statusCode).toBe(201);
    const confirmed = await call(
      'POST',
      `/admin/users/actions/${data<{ challengeId: string }>(started).challengeId}/confirm`,
      token,
      { code: actionCode() },
      DASHBOARD_ORIGIN,
    );
    expect(confirmed.statusCode).toBe(200);
    expect(data(confirmed)).toMatchObject({ action: 'reset-two-step', userId: id });
    expect(await sentSubjects('StudiPod support turned off your two-step verification')).toContain(
      'StudiPod support turned off your two-step verification',
    );
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.users.two_step_reset' },
    });
    expect(audit.metadata).toMatchObject({ userId: id });

    // The candidate logs in with just the password again.
    expect(data<{ accessToken?: string }>(await logIn()).accessToken).toEqual(expect.any(String));
    const again = await call(
      'POST',
      `/admin/users/${id}/actions`,
      token,
      { action: 'reset-two-step', reason: 'Again' },
      DASHBOARD_ORIGIN,
    );
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('TWO_STEP_NOT_ON');
  });
});
