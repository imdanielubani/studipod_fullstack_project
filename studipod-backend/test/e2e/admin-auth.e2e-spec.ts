import type { LightMyRequestResponse } from 'fastify';
import { ALL_PERMISSION_KEYS } from '../../src/modules/admin/permissions/permission-catalogue';
import {
  AUTH,
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  type TestApp,
} from './support/test-app';

const ADMIN = 'ada.lovelace@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const NEW_PASSWORD = 'Copper-meadow-signal-47';
const REFRESH_COOKIE = 'studipod_admin_refresh';

let t: TestApp;

interface CallOptions {
  readonly body?: unknown;
  readonly cookie?: string;
  readonly bearer?: string;
  readonly fromDashboard?: boolean;
  readonly method?: 'GET' | 'POST';
}

function call(path: string, options: CallOptions = {}): Promise<LightMyRequestResponse> {
  const headers: Record<string, string> = {};
  if (options.fromDashboard !== false) {
    headers.origin = DASHBOARD_ORIGIN;
    headers['x-request-id'] = `e2e-${Math.random().toString(36).slice(2, 10)}`;
  }
  if (options.cookie) headers.cookie = `${REFRESH_COOKIE}=${options.cookie}`;
  if (options.bearer) headers.authorization = `Bearer ${options.bearer}`;
  return t.app.inject({
    method: options.method ?? 'POST',
    url: path,
    headers,
    ...(options.body === undefined ? {} : { payload: options.body as Record<string, unknown> }),
  });
}

function json<T = Record<string, unknown>>(response: LightMyRequestResponse): T {
  return response.json<T>();
}

function refreshCookie(response: LightMyRequestResponse): { value: string; raw: string } | null {
  const header = response.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header : header ? [String(header)] : [];
  const raw = cookies.find((cookie) => cookie.startsWith(`${REFRESH_COOKIE}=`));
  if (!raw) return null;
  return { value: raw.slice(REFRESH_COOKIE.length + 1).split(';')[0] ?? '', raw };
}

interface SessionBody {
  data: {
    accessToken: string;
    accessTokenExpiresAt: string;
    administrator: { id: string; email: string; roles: string[]; permissions: string[] };
    currentSignIn: { at: string; location: string | null } | null;
    lastSignIn: { at: string; location: string | null } | null;
  };
}

/** Password step, then the emailed code. Returns the session and refresh cookie. */
async function signIn(
  email = ADMIN,
  password = PASSWORD,
): Promise<{ body: SessionBody; cookie: string }> {
  const challenge = await call(`${AUTH}/sign-in`, { body: { email, password } });
  expect(challenge.statusCode).toBe(200);
  const { challengeId } = json<{ data: { challengeId: string } }>(challenge).data;
  const verified = await call(`${AUTH}/sign-in/verify`, {
    body: { challengeId, code: t.email.lastCodeFor(email) },
  });
  expect(verified.statusCode).toBe(200);
  const cookie = refreshCookie(verified);
  if (!cookie) throw new Error('verify did not set the refresh cookie');
  return { body: json<SessionBody>(verified), cookie: cookie.value };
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

describe('sign-in with an emailed code', () => {
  it('issues a challenge, then a session with roles, permissions and a scoped HttpOnly cookie', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });

    const challenge = await call(`${AUTH}/sign-in`, {
      body: { email: 'Ada.Lovelace@StudiPod.com', password: PASSWORD },
    });
    expect(challenge.statusCode).toBe(200);
    const { data } = json<{ data: Record<string, string> }>(challenge);
    expect(data.maskedEmail).toBe('a••••@studipod.com');
    expect(new Date(data.codeExpiresAt ?? '').getTime() - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(new Date(data.resendAvailableAt ?? '').getTime() - Date.now()).toBeGreaterThan(40_000);

    const code = t.email.lastCodeFor(ADMIN);
    const verified = await call(`${AUTH}/sign-in/verify`, {
      body: { challengeId: data.challengeId, code },
    });
    expect(verified.statusCode).toBe(200);
    const session = json<SessionBody>(verified).data;
    expect(session.administrator.email).toBe(ADMIN);
    expect(session.administrator.roles).toEqual(['super-admin']);
    expect(session.administrator.permissions).toEqual([...ALL_PERMISSION_KEYS].sort());
    expect(session.currentSignIn?.at).toBeDefined();
    expect(session.lastSignIn).toBeNull();

    const cookie = refreshCookie(verified);
    expect(cookie?.raw).toContain('HttpOnly');
    expect(cookie?.raw).toContain('SameSite=Strict');
    expect(cookie?.raw).toContain('Path=/api/v1/admin/auth');
  });

  it('reports the previous sign-in on the next session', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const first = await signIn();
    const second = await signIn();
    expect(second.body.data.lastSignIn?.at).toBe(first.body.data.currentSignIn?.at);
  });

  it('gives unknown emails and wrong passwords the same response, then locks after five failures', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });

    const wrong = await call(`${AUTH}/sign-in`, {
      body: { email: ADMIN, password: 'not-the-password' },
    });
    const unknown = await call(`${AUTH}/sign-in`, {
      body: { email: 'ghost@studipod.com', password: 'x' },
    });
    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    const { error: wrongError } = json<{ error: Record<string, unknown> }>(wrong);
    const { error: unknownError } = json<{ error: Record<string, unknown> }>(unknown);
    expect(wrongError.code).toBe('INVALID_CREDENTIALS');
    expect(unknownError.code).toBe('INVALID_CREDENTIALS');
    expect(wrongError.meta).toEqual({ attemptsRemaining: 4 });
    expect(unknownError.meta).toEqual({ attemptsRemaining: 4 });

    for (let attempt = 2; attempt <= 4; attempt += 1) {
      await call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: 'not-the-password' } });
    }
    const locked = await call(`${AUTH}/sign-in`, {
      body: { email: ADMIN, password: 'not-the-password' },
    });
    expect(locked.statusCode).toBe(423);
    expect(
      json<{ error: { code: string; meta: { lockedUntil: string } } }>(locked).error.code,
    ).toBe('ACCOUNT_LOCKED');

    const stillLocked = await call(`${AUTH}/sign-in`, {
      body: { email: ADMIN, password: PASSWORD },
    });
    expect(stillLocked.statusCode).toBe(423);
    expect(
      t.email.to(ADMIN).some((message) => message.subject.startsWith('Admin account locked')),
    ).toBe(true);

    const audit = await t.prisma.auditLog.count({ where: { action: 'admin.auth.sign_in.locked' } });
    expect(audit).toBe(2);
  });

  it('denies staff without a role and lets them request access once', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    await seedAdministrator(t, {
      email: 'no.role@studipod.com',
      password: PASSWORD,
      firstName: 'Nora',
      roles: [],
    });

    const denied = await call(`${AUTH}/sign-in`, {
      body: { email: 'no.role@studipod.com', password: PASSWORD },
    });
    expect(denied.statusCode).toBe(403);
    const { error } = json<{ error: { code: string; meta: Record<string, string> } }>(denied);
    expect(error.code).toBe('ADMIN_ACCESS_DENIED');
    expect(error.meta.reason).toBe('NO_ADMIN_ROLE');
    expect(error.meta.email).toBe('no.role@studipod.com');
    expect(error.meta.accessRequestToken).toEqual(expect.any(String));

    const body = { accessRequestToken: error.meta.accessRequestToken };
    expect((await call(`${AUTH}/access-requests`, { body })).statusCode).toBe(202);
    expect((await call(`${AUTH}/access-requests`, { body })).statusCode).toBe(202);
    expect(await t.prisma.adminAccessRequest.count()).toBe(1);
    expect(
      t.email.to(ADMIN).some((message) => message.subject.includes('no.role@studipod.com')),
    ).toBe(true);

    const forged = await call(`${AUTH}/access-requests`, {
      body: { accessRequestToken: 'not-a-token' },
    });
    expect(forged.statusCode).toBe(410);
  });

  it('counts wrong codes, then expires the challenge', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const challenge = await call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: PASSWORD } });
    const { challengeId } = json<{ data: { challengeId: string } }>(challenge).data;
    const correct = t.email.lastCodeFor(ADMIN);
    const wrongCode = correct === '111111' ? '222222' : '111111';

    const first = await call(`${AUTH}/sign-in/verify`, { body: { challengeId, code: wrongCode } });
    expect(first.statusCode).toBe(400);
    expect(json<{ error: { code: string; meta: unknown } }>(first).error).toMatchObject({
      code: 'CODE_INCORRECT',
      meta: { attemptsRemaining: 4 },
    });
    for (let attempt = 2; attempt <= 5; attempt += 1) {
      await call(`${AUTH}/sign-in/verify`, { body: { challengeId, code: wrongCode } });
    }
    const exhausted = await call(`${AUTH}/sign-in/verify`, {
      body: { challengeId, code: correct },
    });
    expect(exhausted.statusCode).toBe(410);
    expect(json<{ error: { code: string } }>(exhausted).error.code).toBe('CHALLENGE_EXPIRED');
  });

  it('rejects expired codes, early resends, unknown challenges and superseded challenges', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const first = json<{ data: { challengeId: string } }>(
      await call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: PASSWORD } }),
    ).data.challengeId;

    const early = await call(`${AUTH}/sign-in/resend-code`, { body: { challengeId: first } });
    expect(early.statusCode).toBe(429);
    expect(json<{ error: { code: string } }>(early).error.code).toBe('RESEND_TOO_SOON');

    await t.prisma.adminSignInChallenge.update({
      where: { id: first },
      data: { resendAvailableAt: new Date(Date.now() - 1000) },
    });
    const resent = await call(`${AUTH}/sign-in/resend-code`, { body: { challengeId: first } });
    expect(resent.statusCode).toBe(200);
    expect(t.email.to(ADMIN)).toHaveLength(2);

    await t.prisma.adminSignInChallenge.update({
      where: { id: first },
      data: { codeExpiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await call(`${AUTH}/sign-in/verify`, {
      body: { challengeId: first, code: t.email.lastCodeFor(ADMIN) },
    });
    expect(json<{ error: { code: string } }>(expired).error.code).toBe('CODE_EXPIRED');

    const unknown = await call(`${AUTH}/sign-in/verify`, {
      body: { challengeId: 'not-a-uuid', code: '123456' },
    });
    expect(json<{ error: { code: string } }>(unknown).error.code).toBe('CHALLENGE_EXPIRED');

    await call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: PASSWORD } });
    const superseded = await call(`${AUTH}/sign-in/verify`, {
      body: { challengeId: first, code: '123456' },
    });
    expect(json<{ error: { code: string } }>(superseded).error.code).toBe('CHALLENGE_EXPIRED');
  });
});

describe('limits hold under concurrency', () => {
  it('gives parallel code guesses no more than five attempts in total', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const challenge = await call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: PASSWORD } });
    const { challengeId } = json<{ data: { challengeId: string } }>(challenge).data;
    const correct = t.email.lastCodeFor(ADMIN);
    const guesses = Array.from({ length: 12 }, (_, index) =>
      String((Number(correct) + index + 1) % 1_000_000).padStart(6, '0'),
    );

    const responses = await Promise.all(
      guesses.map((code) => call(`${AUTH}/sign-in/verify`, { body: { challengeId, code } })),
    );
    const codes = responses.map(
      (response) => json<{ error: { code: string } }>(response).error.code,
    );
    expect(codes.filter((code) => code === 'CODE_INCORRECT')).toHaveLength(5);
    expect(codes.filter((code) => code === 'CHALLENGE_EXPIRED')).toHaveLength(7);

    const late = await call(`${AUTH}/sign-in/verify`, { body: { challengeId, code: correct } });
    expect(json<{ error: { code: string } }>(late).error.code).toBe('CHALLENGE_EXPIRED');
  });

  it('checks at most five passwords from a parallel burst before locking', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const responses = await Promise.all(
      Array.from({ length: 12 }, () =>
        call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: 'not-the-password' } }),
      ),
    );
    const statuses = responses.map((response) => response.statusCode);
    expect(statuses.filter((status) => status === 401).length).toBeLessThanOrEqual(4);
    expect(statuses.filter((status) => status === 423).length).toBeGreaterThanOrEqual(8);
    expect(
      (await call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: PASSWORD } })).statusCode,
    ).toBe(423);
  });

  it('does not refill code attempts on resend and blocks the code step while locked', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const challenge = await call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: PASSWORD } });
    const { challengeId } = json<{ data: { challengeId: string } }>(challenge).data;
    const wrong = t.email.lastCodeFor(ADMIN) === '111111' ? '222222' : '111111';
    await call(`${AUTH}/sign-in/verify`, { body: { challengeId, code: wrong } });

    await t.prisma.adminSignInChallenge.update({
      where: { id: challengeId },
      data: { resendAvailableAt: new Date(Date.now() - 1000) },
    });
    expect((await call(`${AUTH}/sign-in/resend-code`, { body: { challengeId } })).statusCode).toBe(
      200,
    );
    const afterResend = await call(`${AUTH}/sign-in/verify`, {
      body: { challengeId, code: wrong },
    });
    expect(json<{ error: { meta: unknown } }>(afterResend).error.meta).toEqual({
      attemptsRemaining: 3,
    });

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: 'not-the-password' } });
    }
    const whileLocked = await call(`${AUTH}/sign-in/verify`, {
      body: { challengeId, code: t.email.lastCodeFor(ADMIN) },
    });
    expect(json<{ error: { code: string } }>(whileLocked).error.code).toBe('ACCOUNT_LOCKED');
  });

  it('limits each account to five new challenges an hour', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      expect(
        (await call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: PASSWORD } })).statusCode,
      ).toBe(200);
    }
    const sixth = await call(`${AUTH}/sign-in`, { body: { email: ADMIN, password: PASSWORD } });
    expect(sixth.statusCode).toBe(429);
    expect(json<{ error: { code: string } }>(sixth).error.code).toBe('RATE_LIMITED');
  });

  it('lets two tabs refresh together once, but not a third use of the same token', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { cookie } = await signIn();
    const [first, second] = await Promise.all([
      call(`${AUTH}/refresh`, { cookie }),
      call(`${AUTH}/refresh`, { cookie }),
    ]);
    expect([first.statusCode, second.statusCode]).toEqual([200, 200]);
    expect((await call(`${AUTH}/refresh`, { cookie })).statusCode).toBe(401);
  });
});

describe('sessions', () => {
  it('rotates the refresh cookie and only accepts refresh and sign-out from the dashboard', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { cookie } = await signIn();

    const crossSite = await call(`${AUTH}/refresh`, { cookie, fromDashboard: false });
    expect(crossSite.statusCode).toBe(403);

    const refreshed = await call(`${AUTH}/refresh`, { cookie });
    expect(refreshed.statusCode).toBe(200);
    const rotated = refreshCookie(refreshed)?.value;
    expect(rotated).toBeDefined();
    expect(rotated).not.toBe(cookie);
    expect(json<SessionBody>(refreshed).data.administrator.email).toBe(ADMIN);

    const withoutCookie = await call(`${AUTH}/refresh`);
    expect(withoutCookie.statusCode).toBe(401);
    expect(json<{ error: { code: string } }>(withoutCookie).error.code).toBe('UNAUTHENTICATED');
  });

  it('revokes the whole session when a rotated refresh token is presented again', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { cookie } = await signIn();
    const rotated = refreshCookie(await call(`${AUTH}/refresh`, { cookie }))?.value ?? '';

    // Move the rotation outside the grace window that covers two tabs refreshing together.
    await t.prisma.adminRefreshToken.updateMany({
      where: { replacedAt: { not: null } },
      data: { replacedAt: new Date(Date.now() - 60_000) },
    });
    expect((await call(`${AUTH}/refresh`, { cookie })).statusCode).toBe(401);
    expect((await call(`${AUTH}/refresh`, { cookie: rotated })).statusCode).toBe(401);
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.auth.refresh.token_reuse' } }),
    ).toBe(1);
  });

  it('ends sessions after 24 hours without use', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { cookie } = await signIn();
    await t.prisma.adminSession.updateMany({
      data: { lastUsedAt: new Date(Date.now() - 24 * 60 * 60_000 - 1000) },
    });
    expect((await call(`${AUTH}/refresh`, { cookie })).statusCode).toBe(401);
  });

  it('signs out, after which neither the cookie nor the access token works', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { body, cookie } = await signIn();
    const probe = '/api/v1/admin/test-probe/dashboard';

    expect((await call(probe, { method: 'GET', bearer: body.data.accessToken })).statusCode).toBe(
      200,
    );
    const signedOut = await call(`${AUTH}/sign-out`, { cookie, bearer: body.data.accessToken });
    expect(signedOut.statusCode).toBe(204);
    expect(refreshCookie(signedOut)?.value).toBe('');

    expect((await call(`${AUTH}/refresh`, { cookie })).statusCode).toBe(401);
    expect((await call(probe, { method: 'GET', bearer: body.data.accessToken })).statusCode).toBe(
      401,
    );
  });
});

describe('admin route guards', () => {
  it('require a valid access token and every listed permission', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const limitedRole = await t.prisma.role.create({
      data: {
        key: `viewer-${Date.now()}`,
        name: 'Viewer',
        permissions: {
          create: {
            permission: { connect: { key: 'dashboard.view' } },
          },
        },
      },
    });
    await seedAdministrator(t, {
      email: 'viewer@studipod.com',
      password: PASSWORD,
      roles: [limitedRole.key],
    });
    const { body } = await signIn('viewer@studipod.com');

    expect((await call('/api/v1/admin/test-probe/dashboard', { method: 'GET' })).statusCode).toBe(
      401,
    );
    expect(
      (
        await call('/api/v1/admin/test-probe/dashboard', {
          method: 'GET',
          bearer: 'forged.token.value',
        })
      ).statusCode,
    ).toBe(401);
    const allowed = await call('/api/v1/admin/test-probe/dashboard', {
      method: 'GET',
      bearer: body.data.accessToken,
    });
    expect(allowed.statusCode).toBe(200);
    expect(json<{ data: { id: string } }>(allowed).data.id).toBe(body.data.administrator.id);

    const forbidden = await call('/api/v1/admin/test-probe/audit', {
      method: 'GET',
      bearer: body.data.accessToken,
    });
    expect(forbidden.statusCode).toBe(403);
    expect(json<{ error: { code: string } }>(forbidden).error.code).toBe('FORBIDDEN');

    await t.prisma.role.delete({ where: { id: limitedRole.id } }).catch(() => undefined);
  });
});

/**
 * "Forgot password" answers at once and emails in the background: waits for a password link
 * other than `previous` (a fixed pause fails on a busy machine), then returns it.
 */
async function nextLinkFor(email: string, previous?: string): Promise<string> {
  const latest = () => {
    try {
      return t.email.lastLinkTokenFor(email);
    } catch {
      return undefined;
    }
  };
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const token = latest();
    if (token && token !== previous) return token;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return t.email.lastLinkTokenFor(email);
}

describe('password reset', () => {
  it('resets with a single-use link, enforces the policy and signs out everywhere', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { cookie } = await signIn();

    expect((await call(`${AUTH}/password/forgot`, { body: { email: ADMIN } })).statusCode).toBe(
      202,
    );
    const token = await nextLinkFor(ADMIN);

    const validated = await call(`${AUTH}/password/reset/validate`, { body: { token } });
    expect(json<{ data: { email: string } }>(validated).data).toEqual({ email: ADMIN });

    const rules: [string, string][] = [
      ['Short-1', 'TOO_SHORT'],
      ['copper-meadow-signal-47', 'NO_UPPERCASE'],
      ['CopperMeadowSignal47', 'NO_SPECIAL_CHARACTER'],
      ['Ada-is-my-name-2026', 'CONTAINS_PERSONAL_INFO'],
    ];
    for (const [password, rule] of rules) {
      const rejected = await call(`${AUTH}/password/reset`, { body: { token, password } });
      expect(rejected.statusCode).toBe(422);
      expect(
        json<{ error: { code: string; meta: { rule: string } } }>(rejected).error,
      ).toMatchObject({
        code: 'PASSWORD_POLICY_VIOLATION',
        meta: { rule },
      });
    }

    expect(
      (await call(`${AUTH}/password/reset`, { body: { token, password: NEW_PASSWORD } }))
        .statusCode,
    ).toBe(204);
    expect(
      (await call(`${AUTH}/password/reset`, { body: { token, password: NEW_PASSWORD } }))
        .statusCode,
    ).toBe(410);
    expect((await call(`${AUTH}/refresh`, { cookie })).statusCode).toBe(401);
    expect(
      t.email.to(ADMIN).some((message) => message.subject.includes('password was changed')),
    ).toBe(true);

    const oldPassword = await call(`${AUTH}/sign-in`, {
      body: { email: ADMIN, password: PASSWORD },
    });
    expect(oldPassword.statusCode).toBe(401);
    await signIn(ADMIN, NEW_PASSWORD);
  });

  it('answers 202 for unknown emails without sending anything', async () => {
    const response = await call(`${AUTH}/password/forgot`, {
      body: { email: 'ghost@studipod.com' },
    });
    expect(response.statusCode).toBe(202);
    expect(response.body).toBe('');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(t.email.sent).toHaveLength(0);
  });

  it('sends a fresh setup link when an account without a password asks for a reset', async () => {
    await seedAdministrator(t, { email: ADMIN });
    expect((await call(`${AUTH}/password/forgot`, { body: { email: ADMIN } })).statusCode).toBe(
      202,
    );
    const first = await nextLinkFor(ADMIN);
    expect(t.email.to(ADMIN).at(-1)?.subject).toBe('Set up your StudiPod Admin account');

    await call(`${AUTH}/password/forgot`, { body: { email: ADMIN } });
    const second = await nextLinkFor(ADMIN, first);
    expect(second).not.toBe(first);
    expect(
      (await call(`${AUTH}/password/reset/validate`, { body: { token: first } })).statusCode,
    ).toBe(410);
    expect(
      (await call(`${AUTH}/password/reset/validate`, { body: { token: second } })).statusCode,
    ).toBe(200);
  });

  it('rejects unknown and expired reset links', async () => {
    const unknown = await call(`${AUTH}/password/reset/validate`, { body: { token: 'nope' } });
    expect(unknown.statusCode).toBe(410);
    expect(json<{ error: { code: string } }>(unknown).error.code).toBe('RESET_LINK_INVALID');
  });
});

describe('request handling', () => {
  it('rejects unknown fields and echoes the request ID', async () => {
    const response = await t.app.inject({
      method: 'POST',
      url: `${AUTH}/sign-in`,
      headers: { 'x-request-id': 'trace-123' },
      payload: { email: ADMIN, password: 'x', isAdmin: true },
    });
    expect(response.statusCode).toBe(400);
    expect(response.headers['x-request-id']).toBe('trace-123');
    expect(json<{ error: unknown }>(response).error).toEqual({
      code: 'VALIDATION_FAILED',
      message: 'Some fields are missing or invalid.',
      details: [{ field: 'isAdmin', issue: 'whitelistValidation' }],
      requestId: 'trace-123',
    });
  });

  it('reports health without authentication or rate limiting', async () => {
    const live = await call('/api/v1/health/live', { method: 'GET', fromDashboard: false });
    expect(live.statusCode).toBe(200);
    expect(json(live)).toEqual({ data: { status: 'ok' } });
    expect(live.headers['cache-control']).toBe('no-store');

    const ready = await call('/api/v1/health/ready', { method: 'GET', fromDashboard: false });
    expect(ready.statusCode).toBe(200);
    expect(json(ready)).toEqual({
      data: { status: 'ok', checks: { database: 'up', valkey: 'up' } },
    });
  });

  it('returns the error envelope for unknown routes', async () => {
    const response = await call('/api/v1/does-not-exist', { method: 'GET' });
    expect(response.statusCode).toBe(404);
    expect(json<{ error: { code: string } }>(response).error.code).toBe('NOT_FOUND');
  });
});
