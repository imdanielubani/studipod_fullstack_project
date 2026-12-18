import type { LightMyRequestResponse } from 'fastify';
import sharp from 'sharp';
import {
  ALL_PERMISSION_KEYS,
  SENSITIVE_PERMISSION_KEYS,
} from '../../src/modules/admin/permissions/permission-catalogue';
import {
  AUTH,
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  TEST_MEDIA_URL,
  type TestApp,
} from './support/test-app';

const ME = '/api/v1/admin/me';
const ADMIN = 'ada.lovelace@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const NEW_PASSWORD = 'Copper-meadow-signal-47';
const REFRESH_COOKIE = 'studipod_admin_refresh';
const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const UNKNOWN_ID = '01a23106-0000-7000-8000-000000000000';

let t: TestApp;

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface CallOptions {
  readonly method?: Method;
  readonly body?: unknown;
  readonly bearer?: string;
  readonly cookie?: string;
  readonly userAgent?: string;
  readonly headers?: Record<string, string>;
}

function call(path: string, options: CallOptions = {}): Promise<LightMyRequestResponse> {
  const headers: Record<string, string> = {
    origin: DASHBOARD_ORIGIN,
    'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
    'user-agent': options.userAgent ?? CHROME_WINDOWS,
    ...options.headers,
  };
  if (options.bearer) headers.authorization = `Bearer ${options.bearer}`;
  if (options.cookie) headers.cookie = `${REFRESH_COOKIE}=${options.cookie}`;
  return t.app.inject({
    method: options.method ?? 'GET',
    url: path,
    headers,
    ...(options.body === undefined ? {} : { payload: options.body as Record<string, unknown> }),
  });
}

function data<T>(response: LightMyRequestResponse): T {
  return response.json<{ data: T }>().data;
}

function errorOf(response: LightMyRequestResponse): {
  code: string;
  meta?: Record<string, unknown>;
  details?: { field: string; issue: string }[];
} {
  return response.json<{ error: ReturnType<typeof errorOf> }>().error;
}

interface FormPart {
  readonly name: string;
  readonly data: Buffer | string;
  readonly filename?: string;
  readonly contentType?: string;
}

/** A multipart/form-data body, as a browser would send it. */
function multipart(parts: readonly FormPart[]): { body: Buffer; contentType: string } {
  const boundary = `----studipod${Math.random().toString(16).slice(2)}`;
  const chunks = parts.flatMap((part) => {
    const disposition = part.filename
      ? `form-data; name="${part.name}"; filename="${part.filename}"`
      : `form-data; name="${part.name}"`;
    const type = part.contentType ? `\r\nContent-Type: ${part.contentType}` : '';
    return [
      Buffer.from(`--${boundary}\r\nContent-Disposition: ${disposition}${type}\r\n\r\n`),
      Buffer.isBuffer(part.data) ? part.data : Buffer.from(part.data),
      Buffer.from('\r\n'),
    ];
  });
  return {
    body: Buffer.concat([...chunks, Buffer.from(`--${boundary}--\r\n`)]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

function testImage(width: number, height: number, format: 'jpeg' | 'png' | 'gif'): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 40, g: 120, b: 220 } },
  })
    .toFormat(format)
    .toBuffer();
}

function uploadPhoto(token: string, parts: readonly FormPart[]): Promise<LightMyRequestResponse> {
  const { body, contentType } = multipart(parts);
  return call(`${ME}/photo`, {
    method: 'PUT',
    bearer: token,
    body,
    headers: { 'content-type': contentType },
  });
}

interface Session {
  readonly token: string;
  readonly cookie: string;
}

async function signIn(
  options: { password?: string; userAgent?: string; headers?: Record<string, string> } = {},
): Promise<Session> {
  const request = { userAgent: options.userAgent, headers: options.headers };
  const challenge = await call(`${AUTH}/sign-in`, {
    ...request,
    method: 'POST',
    body: { email: ADMIN, password: options.password ?? PASSWORD },
  });
  expect(challenge.statusCode).toBe(200);
  const verified = await call(`${AUTH}/sign-in/verify`, {
    ...request,
    method: 'POST',
    body: {
      challengeId: data<{ challengeId: string }>(challenge).challengeId,
      code: t.email.lastCodeFor(ADMIN),
    },
  });
  expect(verified.statusCode).toBe(200);
  const setCookie = [verified.headers['set-cookie']].flat().map(String);
  const cookie =
    setCookie
      .find((value) => value.startsWith(`${REFRESH_COOKIE}=`))
      ?.slice(REFRESH_COOKIE.length + 1)
      .split(';')[0] ?? '';
  return { token: data<{ accessToken: string }>(verified).accessToken, cookie };
}

interface Profile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string | null;
  jobTitle: string | null;
  phoneMasked: string | null;
  status: string;
  roles: string[];
  permissionCount: number;
  sensitivePermissionCount: number;
  memberSince: string;
  timeZone: string;
  lastSignIn: { at: string; location: string | null } | null;
  password: { lastChangedAt: string; maxAgeDays: number };
}

interface SessionRow {
  id: string;
  device: { label: string; kind: string };
  location: string | null;
  ipMasked: string | null;
  lastActiveAt: string;
  isCurrent: boolean;
}

interface ActivityEvent {
  id: string;
  type: string;
  failureReason: string | null;
  otherSessionsSignedOut: number | null;
  deviceLabel: string | null;
  location: string | null;
  reportedAt: string | null;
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

describe('every /admin/me endpoint', () => {
  it('requires a valid access token', async () => {
    const routes: [Method, string][] = [
      ['GET', `${ME}/profile`],
      ['PATCH', `${ME}/profile`],
      ['GET', `${ME}/sessions`],
      ['DELETE', `${ME}/sessions/${UNKNOWN_ID}`],
      ['POST', `${ME}/sessions/sign-out-others`],
      ['GET', `${ME}/sign-in-activity`],
      ['POST', `${ME}/sign-in-activity/${UNKNOWN_ID}/report`],
      ['POST', `${ME}/password`],
      ['PUT', `${ME}/photo`],
      ['DELETE', `${ME}/photo`],
    ];
    for (const [method, path] of routes) {
      const response = await call(path, { method, bearer: 'not-a-token' });
      expect([method, path, response.statusCode]).toEqual([method, path, 401]);
      expect(errorOf(response).code).toBe('UNAUTHENTICATED');
    }
  });
});

describe('profile', () => {
  it('returns the profile with counts, the previous sign-in and the password age', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    await signIn({ headers: { 'cf-ipcountry': 'NG', 'cf-ipcity': 'Lagos' } });
    const { token } = await signIn();

    const response = await call(`${ME}/profile`, { bearer: token });
    expect(response.statusCode).toBe(200);
    const profile = data<Profile>(response);
    expect(profile).toMatchObject({
      email: ADMIN,
      firstName: 'Ada',
      lastName: 'Lovelace',
      displayName: null,
      jobTitle: null,
      phoneMasked: null,
      status: 'ACTIVE',
      roles: ['super-admin'],
      // A super administrator holds every permission there is.
      permissionCount: ALL_PERMISSION_KEYS.length,
      sensitivePermissionCount: SENSITIVE_PERMISSION_KEYS.size,
      timeZone: 'Africa/Lagos',
      password: { maxAgeDays: 90 },
    });
    expect(profile.lastSignIn?.location).toBe('Lagos, NG');
  });

  it('saves changes, masks the phone, keeps omitted fields and audits field names only', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();

    const saved = await call(`${ME}/profile`, {
      method: 'PATCH',
      bearer: token,
      body: {
        firstName: '  Augusta ',
        lastName: 'King',
        displayName: 'Ada K.',
        jobTitle: 'Platform Lead',
        phone: '+234 803 123 4214',
      },
    });
    expect(saved.statusCode).toBe(200);
    expect(data<Profile>(saved)).toMatchObject({
      firstName: 'Augusta',
      displayName: 'Ada K.',
      jobTitle: 'Platform Lead',
      phoneMasked: '+234 ••• 4214',
    });
    expect(saved.body).not.toContain('123');

    const kept = await call(`${ME}/profile`, {
      method: 'PATCH',
      bearer: token,
      body: { firstName: 'Augusta', lastName: 'King', jobTitle: '' },
    });
    expect(data<Profile>(kept)).toMatchObject({
      displayName: 'Ada K.',
      jobTitle: null,
      phoneMasked: '+234 ••• 4214',
    });

    const removed = await call(`${ME}/profile`, {
      method: 'PATCH',
      bearer: token,
      body: { firstName: 'Augusta', lastName: 'King', phone: null },
    });
    expect(data<Profile>(removed).phoneMasked).toBeNull();

    const audits = await t.prisma.auditLog.findMany({
      where: { action: 'admin.account.profile_updated' },
      orderBy: { createdAt: 'asc' },
    });
    expect(audits.map((audit) => audit.metadata)).toEqual([
      { fields: ['firstName', 'lastName', 'displayName', 'jobTitle', 'phone'] },
      { fields: ['jobTitle'] },
      { fields: ['phone'] },
    ]);
  });

  it.each([
    [{ firstName: '', lastName: 'King' }, 'firstName'],
    [{ firstName: 'A'.repeat(51), lastName: 'King' }, 'firstName'],
    [{ firstName: 'Ada', lastName: 'King', displayName: 'A' }, 'displayName'],
    [{ firstName: 'Ada', lastName: 'King', jobTitle: 'J'.repeat(81) }, 'jobTitle'],
    [{ firstName: 'Ada', lastName: 'King', phone: '0803 123 4214' }, 'phone'],
    [{ firstName: 'Ada', lastName: 'King', phone: '+234 80' }, 'phone'],
  ])('rejects %j on %s', async (body, field) => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    const response = await call(`${ME}/profile`, { method: 'PATCH', bearer: token, body });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response).code).toBe('VALIDATION_FAILED');
    expect(errorOf(response).details?.map((detail) => detail.field)).toEqual([field]);
  });

  it('refuses changes to the email, roles or status', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    const response = await call(`${ME}/profile`, {
      method: 'PATCH',
      bearer: token,
      body: { firstName: 'Ada', lastName: 'King', email: 'other@studipod.com', roles: [] },
    });
    expect(response.statusCode).toBe(400);
  });
});

describe('sessions', () => {
  it('lists active sessions with this device first and hides ended ones', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const phone = await signIn({ userAgent: SAFARI_IPHONE });
    const signedOut = await signIn();
    await call(`${AUTH}/sign-out`, { method: 'POST', bearer: signedOut.token });
    const current = await signIn({ headers: { 'cf-ipcountry': 'NG', 'cf-ipcity': 'Abuja' } });

    const sessions = data<SessionRow[]>(await call(`${ME}/sessions`, { bearer: current.token }));
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toMatchObject({
      device: { label: 'Chrome on Windows', kind: 'DESKTOP' },
      location: 'Abuja, NG',
      ipMasked: '127.0.•••.1',
      isCurrent: true,
    });
    expect(sessions[1]).toMatchObject({
      device: { label: 'Safari on iPhone', kind: 'MOBILE' },
      isCurrent: false,
    });
    expect(phone.token).toBeDefined();
  });

  it('signs out another session at once, but not this one or someone else’s', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const other = await signIn({ userAgent: SAFARI_IPHONE });
    const current = await signIn();
    const sessions = data<SessionRow[]>(await call(`${ME}/sessions`, { bearer: current.token }));
    const [mine, theirs] = [sessions[0]?.id ?? '', sessions[1]?.id ?? ''];

    const own = await call(`${ME}/sessions/${mine}`, { method: 'DELETE', bearer: current.token });
    expect(own.statusCode).toBe(409);
    expect(errorOf(own).code).toBe('CURRENT_SESSION');

    const ended = await call(`${ME}/sessions/${theirs}`, {
      method: 'DELETE',
      bearer: current.token,
    });
    expect(ended.statusCode).toBe(204);
    expect((await call(`${ME}/profile`, { bearer: other.token })).statusCode).toBe(401);
    expect(
      (await call(`${AUTH}/refresh`, { method: 'POST', cookie: other.cookie })).statusCode,
    ).toBe(401);
    const again = await call(`${ME}/sessions/${theirs}`, {
      method: 'DELETE',
      bearer: current.token,
    });
    expect(again.statusCode).toBe(204);
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.account.session_signed_out' } }),
    ).toBe(1);

    await seedAdministrator(t, { email: 'grace.hopper@studipod.com' });
    const strangers = await t.prisma.adminSession.create({
      data: {
        administrator: { connect: { email: 'grace.hopper@studipod.com' } },
        lastUsedAt: new Date(),
      },
    });
    for (const id of [strangers.id, UNKNOWN_ID, 'not-a-uuid']) {
      const response = await call(`${ME}/sessions/${id}`, {
        method: 'DELETE',
        bearer: current.token,
      });
      expect(response.statusCode).toBe(404);
    }
    expect(
      (await t.prisma.adminSession.findUniqueOrThrow({ where: { id: strangers.id } })).revokedAt,
    ).toBeNull();
  });

  it('signs out every other session and keeps this one', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const first = await signIn();
    await signIn({ userAgent: SAFARI_IPHONE });
    const current = await signIn();

    const response = await call(`${ME}/sessions/sign-out-others`, {
      method: 'POST',
      bearer: current.token,
    });
    expect(response.statusCode).toBe(200);
    expect(data(response)).toEqual({ signedOutCount: 2 });
    expect((await call(`${ME}/profile`, { bearer: first.token })).statusCode).toBe(401);
    expect(data<SessionRow[]>(await call(`${ME}/sessions`, { bearer: current.token }))).toEqual([
      expect.objectContaining({ isCurrent: true }),
    ]);
  });
});

describe('sign-in activity', () => {
  it('lists sign-ins, failed attempts and password changes, newest first', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    await call(`${AUTH}/sign-in`, {
      method: 'POST',
      body: { email: ADMIN, password: 'wrong-password-1' },
      headers: { 'cf-ipcountry': 'NG', 'cf-ipcity': 'Ibadan' },
    });
    const challenge = await call(`${AUTH}/sign-in`, {
      method: 'POST',
      body: { email: ADMIN, password: PASSWORD },
    });
    const wrongCode = t.email.lastCodeFor(ADMIN) === '000000' ? '111111' : '000000';
    await call(`${AUTH}/sign-in/verify`, {
      method: 'POST',
      body: { challengeId: data<{ challengeId: string }>(challenge).challengeId, code: wrongCode },
    });
    const { token } = await signIn();
    await call(`${ME}/password`, {
      method: 'POST',
      bearer: token,
      body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
    });
    // Older than 30 days: not shown.
    await t.prisma.auditLog.create({
      data: {
        action: 'admin.auth.sign_in.failed',
        outcome: 'FAILURE',
        email: ADMIN,
        createdAt: new Date(Date.now() - 31 * 24 * 60 * 60_000),
      },
    });

    const events = data<ActivityEvent[]>(await call(`${ME}/sign-in-activity`, { bearer: token }));
    expect(events.map((event) => [event.type, event.failureReason])).toEqual([
      ['PASSWORD_CHANGED', null],
      ['SIGN_IN_SUCCEEDED', null],
      ['SIGN_IN_FAILED', 'WRONG_CODE'],
      ['SIGN_IN_FAILED', 'WRONG_PASSWORD'],
    ]);
    expect(events[0]?.otherSessionsSignedOut).toBe(0);
    expect(events.at(-1)).toMatchObject({
      location: 'Ibadan, NG',
      deviceLabel: 'Chrome on Windows',
    });
  });

  it('shows attempts made while the account was locked', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    await t.prisma.auditLog.create({
      data: { action: 'admin.auth.sign_in.locked', outcome: 'FAILURE', email: ADMIN },
    });
    const events = data<ActivityEvent[]>(await call(`${ME}/sign-in-activity`, { bearer: token }));
    expect(events[0]).toMatchObject({ type: 'SIGN_IN_FAILED', failureReason: 'ACCOUNT_LOCKED' });
  });

  it('reports a failed attempt once, alerts the Super Admins and refuses other events', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    await call(`${AUTH}/sign-in`, {
      method: 'POST',
      body: { email: ADMIN, password: 'wrong-password-1' },
    });
    const { token } = await signIn();
    const events = data<ActivityEvent[]>(await call(`${ME}/sign-in-activity`, { bearer: token }));
    const failed = events.find((event) => event.type === 'SIGN_IN_FAILED');
    const succeeded = events.find((event) => event.type === 'SIGN_IN_SUCCEEDED');
    if (!failed || !succeeded) throw new Error('expected both events');

    const report = (id: string) =>
      call(`${ME}/sign-in-activity/${id}/report`, { method: 'POST', bearer: token });
    expect((await report(failed.id)).statusCode).toBe(204);
    expect((await report(failed.id)).statusCode).toBe(204);
    expect((await report(succeeded.id)).statusCode).toBe(404);
    expect((await report(UNKNOWN_ID)).statusCode).toBe(404);
    expect((await report('not-a-uuid')).statusCode).toBe(404);

    const after = data<ActivityEvent[]>(await call(`${ME}/sign-in-activity`, { bearer: token }));
    expect(after.find((event) => event.id === failed.id)?.reportedAt).toEqual(expect.any(String));
    const alerts = t.email.sent.filter((message) => message.subject.startsWith('Suspicious'));
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.to).toBe(ADMIN);
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.account.sign_in_reported' } }),
    ).toBe(1);
  });

  it('does not let one administrator report another administrator’s attempts', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const otherId = await seedAdministrator(t, { email: 'grace.hopper@studipod.com' });
    const theirs = await t.prisma.auditLog.create({
      data: { action: 'admin.auth.sign_in.failed', outcome: 'FAILURE', administratorId: otherId },
    });
    const { token } = await signIn();
    const response = await call(`${ME}/sign-in-activity/${theirs.id}/report`, {
      method: 'POST',
      bearer: token,
    });
    expect(response.statusCode).toBe(404);
  });
});

describe('change password', () => {
  it('changes it, keeps this session, signs out the others and emails the owner', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const other = await signIn({ userAgent: SAFARI_IPHONE });
    const current = await signIn();
    t.email.sent.length = 0;

    const response = await call(`${ME}/password`, {
      method: 'POST',
      bearer: current.token,
      body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
    });
    expect(response.statusCode).toBe(200);
    expect(data(response)).toEqual({ otherSessionsSignedOut: 1 });

    expect((await call(`${ME}/profile`, { bearer: current.token })).statusCode).toBe(200);
    expect((await call(`${ME}/profile`, { bearer: other.token })).statusCode).toBe(401);
    expect(
      t.email
        .to(ADMIN)
        .map((message) => message.text)
        .join('\n'),
    ).toContain('signed out on your other devices');

    const oldPassword = await call(`${AUTH}/sign-in`, {
      method: 'POST',
      body: { email: ADMIN, password: PASSWORD },
    });
    expect(oldPassword.statusCode).toBe(401);
    expect((await signIn({ password: NEW_PASSWORD })).token).toEqual(expect.any(String));
  });

  it('reports a wrong current password without ending the session, then locks after 5', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    const attempt = () =>
      call(`${ME}/password`, {
        method: 'POST',
        bearer: token,
        body: { currentPassword: 'not-my-password', newPassword: NEW_PASSWORD },
      });

    for (let remaining = 4; remaining >= 1; remaining -= 1) {
      const response = await attempt();
      expect(response.statusCode).toBe(400);
      expect(errorOf(response)).toMatchObject({
        code: 'INVALID_CREDENTIALS',
        meta: { attemptsRemaining: remaining },
      });
    }
    const locked = await attempt();
    expect(locked.statusCode).toBe(423);
    expect(errorOf(locked).code).toBe('ACCOUNT_LOCKED');
    expect((await attempt()).statusCode).toBe(423);
    expect((await call(`${ME}/profile`, { bearer: token })).statusCode).toBe(200);
  });

  it('applies the password rules and leaves the password unchanged on failure', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    for (const [newPassword, rule] of [
      ['Short-1', 'TOO_SHORT'],
      ['copper-meadow-signal-47', 'NO_UPPERCASE'],
      ['CopperMeadowSignal47', 'NO_SPECIAL_CHARACTER'],
      ['Ada-is-my-name-2026', 'CONTAINS_PERSONAL_INFO'],
    ] as const) {
      const response = await call(`${ME}/password`, {
        method: 'POST',
        bearer: token,
        body: { currentPassword: PASSWORD, newPassword },
      });
      expect(response.statusCode).toBe(422);
      expect(errorOf(response)).toMatchObject({
        code: 'PASSWORD_POLICY_VIOLATION',
        meta: { rule },
      });
    }
    expect((await signIn()).token).toEqual(expect.any(String));
  });
});

describe('profile photo', () => {
  const photoPart = async (format: 'jpeg' | 'png' | 'gif' = 'jpeg', width = 800, height = 600) => ({
    name: 'photo',
    filename: `me.${format}`,
    contentType: `image/${format}`,
    data: await testImage(width, height, format),
  });

  it('stores a square WebP and returns its URL on the profile and the session', async () => {
    const id = await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token, cookie } = await signIn();

    const response = await uploadPhoto(token, [await photoPart('jpeg')]);
    expect(response.statusCode).toBe(200);
    const { photoUrl } = data<Profile & { photoUrl: string | null }>(response);
    expect(photoUrl).toMatch(
      new RegExp(`^${TEST_MEDIA_URL}/admins/${id}/photo-[0-9a-f-]{36}\\.webp$`),
    );

    const [stored] = [...t.storage.objects.values()];
    expect(t.storage.objects.size).toBe(1);
    expect(stored).toMatchObject({
      contentType: 'image/webp',
      cacheControl: 'public, max-age=31536000, immutable',
    });
    expect(await sharp(stored?.body).metadata()).toMatchObject({
      format: 'webp',
      width: 512,
      height: 512,
    });

    const refreshed = await call(`${AUTH}/refresh`, { method: 'POST', cookie });
    expect(
      data<{ administrator: { photoUrl: string | null } }>(refreshed).administrator.photoUrl,
    ).toBe(photoUrl);
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.account.photo_updated' } }),
    ).toBe(1);
  });

  it('replaces the previous photo and deletes it from storage', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    const first = data<{ photoUrl: string }>(await uploadPhoto(token, [await photoPart('jpeg')]));
    const second = data<{ photoUrl: string }>(await uploadPhoto(token, [await photoPart('png')]));
    expect(second.photoUrl).not.toBe(first.photoUrl);
    expect([...t.storage.objects.keys()].map((key) => `${TEST_MEDIA_URL}/${key}`)).toEqual([
      second.photoUrl,
    ]);
  });

  it('removes the photo, and removing again changes nothing', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    await uploadPhoto(token, [await photoPart()]);

    const removed = await call(`${ME}/photo`, { method: 'DELETE', bearer: token });
    expect(removed.statusCode).toBe(204);
    expect(t.storage.objects.size).toBe(0);
    expect(
      data<{ photoUrl: string | null }>(await call(`${ME}/profile`, { bearer: token })).photoUrl,
    ).toBeNull();
    expect((await call(`${ME}/photo`, { method: 'DELETE', bearer: token })).statusCode).toBe(204);
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.account.photo_removed' } }),
    ).toBe(1);
  });

  it.each([
    [
      'a file that is not an image',
      { name: 'photo', filename: 'me.jpg', contentType: 'image/jpeg', data: 'hello' },
      'NOT_AN_IMAGE',
    ],
    ['a GIF', 'gif', 'UNSUPPORTED_FORMAT'],
    [
      'an SVG',
      {
        name: 'photo',
        filename: 'me.svg',
        contentType: 'image/svg+xml',
        data: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"></svg>',
      },
      'UNSUPPORTED_FORMAT',
    ],
    ['a tiny image', 'tiny', 'TOO_SMALL'],
  ] as const)('rejects %s and stores nothing', async (_label, part, reason) => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    const formPart =
      part === 'gif'
        ? await photoPart('gif')
        : part === 'tiny'
          ? await photoPart('png', 400, 100)
          : part;
    const response = await uploadPhoto(token, [formPart]);
    expect(response.statusCode).toBe(422);
    expect(errorOf(response)).toMatchObject({ code: 'PHOTO_INVALID', meta: { reason } });
    if (reason === 'TOO_SMALL') expect(errorOf(response).meta).toMatchObject({ minDimension: 128 });
    expect(t.storage.objects.size).toBe(0);
  });

  it('rejects files over 5 MB', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    const response = await uploadPhoto(token, [
      {
        name: 'photo',
        filename: 'big.jpg',
        contentType: 'image/jpeg',
        data: Buffer.alloc(5 * 1024 * 1024 + 1, 1),
      },
    ]);
    expect(response.statusCode).toBe(413);
    expect(errorOf(response)).toMatchObject({
      code: 'PHOTO_TOO_LARGE',
      meta: { maxBytes: 5242880 },
    });
    expect(t.storage.objects.size).toBe(0);
  });

  it('requires exactly one file in the "photo" field', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    const valid = await photoPart();
    const attempts = [
      uploadPhoto(token, [{ ...valid, name: 'avatar' }]),
      uploadPhoto(token, [valid, { ...valid, filename: 'second.jpg' }]),
      uploadPhoto(token, [{ name: 'note', data: 'hi' }, valid]),
      call(`${ME}/photo`, { method: 'PUT', bearer: token, body: { photo: 'not-a-file' } }),
    ];
    for (const response of await Promise.all(attempts)) {
      expect(response.statusCode).toBe(400);
      expect(errorOf(response)).toMatchObject({
        code: 'VALIDATION_FAILED',
        details: [{ field: 'photo', issue: 'isRequired' }],
      });
    }
    expect(t.storage.objects.size).toBe(0);
  });

  it('answers 400, not 500, for a malformed multipart body', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    const { body, contentType } = multipart([await photoPart()]);
    const response = await call(`${ME}/photo`, {
      method: 'PUT',
      bearer: token,
      // Cut off before the closing boundary, as a dropped connection would.
      body: body.subarray(0, Math.floor(body.length / 2)),
      headers: { 'content-type': contentType },
    });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response).code).toBe('VALIDATION_FAILED');
    expect(t.storage.objects.size).toBe(0);
  });

  it('deletes the new photo when saving it to the account fails', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    const transaction = jest
      .spyOn(t.prisma, '$transaction')
      .mockRejectedValueOnce(new Error('database unavailable'));
    try {
      const response = await uploadPhoto(token, [await photoPart()]);
      expect(response.statusCode).toBe(500);
    } finally {
      transaction.mockRestore();
    }
    expect(t.storage.objects.size).toBe(0);
  });

  it('answers 503 when file storage is not configured', async () => {
    await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
    const { token } = await signIn();
    t.storage.configured = false;
    const response = await uploadPhoto(token, [await photoPart()]);
    expect(response.statusCode).toBe(503);
    expect(errorOf(response).code).toBe('SERVICE_UNAVAILABLE');
  });
});
