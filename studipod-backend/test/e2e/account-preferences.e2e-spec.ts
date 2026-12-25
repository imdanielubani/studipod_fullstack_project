import type { LightMyRequestResponse } from 'fastify';
import { DataExportBuilder } from '../../src/modules/data-export/data-export-builder.service';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

// Settings › Language & region saved to the account (src/gateway/account,
// GET and PATCH /account/preferences).

const API = '/api/v1';
const EMAIL = 'amara.okafor@example.com';
const PASSWORD = 'Harbour#Lantern92';

let t: TestApp;

function call(
  method: 'GET' | 'PATCH' | 'POST' | 'PUT',
  path: string,
  token?: string,
  body?: Record<string, unknown>,
  headers: Record<string, string> = {
    origin: WEBAPP_ORIGIN,
    'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
  },
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { payload: body }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{ error: { code: string } }>().error;

async function candidate(): Promise<{ id: string; token: string }> {
  const user = await t.prisma.user.create({
    data: {
      email: EMAIL,
      firstName: 'Amara',
      lastName: 'Okafor',
      emailVerifiedAt: new Date(),
      passwordHash: await t.hasher.hash(PASSWORD),
    },
  });
  const response = await call('POST', '/auth/log-in', undefined, {
    email: EMAIL,
    password: PASSWORD,
    remember: true,
  });
  expect(response.statusCode).toBe(200);
  return { id: user.id, token: data<{ accessToken: string }>(response).accessToken };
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

describe('Settings › Language & region', () => {
  it('gives the defaults until something is saved', async () => {
    const me = await candidate();
    const response = await call('GET', '/account/preferences', me.token);
    expect(response.statusCode).toBe(200);
    expect(data(response)).toEqual({
      language: 'en-GB',
      timeFormat: '12h',
      dateFormat: 'weekday',
      weekStart: 'monday',
      secondTimeZone: null,
      updatedAt: null,
      cookies: null,
      consentUpdatedAt: null,
    });
    expect(await t.prisma.userPreferences.count()).toBe(0);
  });

  it('saves only what changes and keeps it for the next read', async () => {
    const me = await candidate();
    const saved = await call('PATCH', '/account/preferences', me.token, { timeFormat: '24h' });
    expect(saved.statusCode).toBe(200);
    expect(data(saved)).toMatchObject({
      timeFormat: '24h',
      dateFormat: 'weekday',
      weekStart: 'monday',
    });

    await call('PATCH', '/account/preferences', me.token, {
      dateFormat: 'iso',
      weekStart: 'sunday',
    });
    const read = data<{ updatedAt: string | null }>(
      await call('GET', '/account/preferences', me.token),
    );
    expect(read).toMatchObject({
      language: 'en-GB',
      timeFormat: '24h',
      dateFormat: 'iso',
      weekStart: 'sunday',
    });
    expect(read.updatedAt).not.toBeNull();
    const row = await t.prisma.userPreferences.findUniqueOrThrow({ where: { userId: me.id } });
    expect(row).toMatchObject({ timeFormat: '24h', dateFormat: 'iso', weekStart: 'sunday' });
  });

  it('saves the second timezone as sent, and clears it with null', async () => {
    const me = await candidate();
    const saved = await call('PATCH', '/account/preferences', me.token, {
      secondTimeZone: 'Asia/Kolkata',
    });
    expect(saved.statusCode).toBe(200);
    expect(data(saved)).toMatchObject({ secondTimeZone: 'Asia/Kolkata', timeFormat: '12h' });
    expect(data(await call('GET', '/account/preferences', me.token))).toMatchObject({
      secondTimeZone: 'Asia/Kolkata',
    });

    const cleared = await call('PATCH', '/account/preferences', me.token, {
      secondTimeZone: null,
    });
    expect(data(cleared)).toMatchObject({ secondTimeZone: null });
    const row = await t.prisma.userPreferences.findUniqueOrThrow({ where: { userId: me.id } });
    expect(row.secondTimeZone).toBeNull();
  });

  it('changes nothing for an empty body', async () => {
    const me = await candidate();
    const response = await call('PATCH', '/account/preferences', me.token, {});
    expect(response.statusCode).toBe(200);
    expect(data(response)).toMatchObject({ timeFormat: '12h', updatedAt: null });
    expect(await t.prisma.userPreferences.count()).toBe(0);
  });

  it('refuses values that are not offered and unknown fields', async () => {
    const me = await candidate();
    for (const body of [
      { timeFormat: '13h' },
      { dateFormat: 'MM/DD/YYYY' },
      { weekStart: 'friday' },
      { language: 'fr-FR' },
      { theme: 'dark' },
      { secondTimeZone: 'Mars/Olympus_Mons' },
      { secondTimeZone: 42 },
      { secondTimeZone: `Europe/${'x'.repeat(70)}` },
    ]) {
      const response = await call('PATCH', '/account/preferences', me.token, body);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe('VALIDATION_FAILED');
    }
    expect(await t.prisma.userPreferences.count()).toBe(0);
  });

  it('needs the access token, and a StudiPod app for changes', async () => {
    const me = await candidate();
    expect((await call('GET', '/account/preferences')).statusCode).toBe(401);
    expect(
      (await call('PATCH', '/account/preferences', undefined, { timeFormat: '24h' })).statusCode,
    ).toBe(401);

    const elsewhere = await call(
      'PATCH',
      '/account/preferences',
      me.token,
      { timeFormat: '24h' },
      { origin: 'https://evil.example.com', 'x-request-id': 'e2e-x' },
    );
    expect(elsewhere.statusCode).toBe(403);
    const noRequestId = await call(
      'PATCH',
      '/account/preferences',
      me.token,
      { timeFormat: '24h' },
      { origin: WEBAPP_ORIGIN },
    );
    expect(noRequestId.statusCode).toBe(403);
    expect(await t.prisma.userPreferences.count()).toBe(0);
  });

  it('is part of Download your data', async () => {
    const me = await candidate();
    await call('PATCH', '/account/preferences', me.token, {
      weekStart: 'saturday',
      secondTimeZone: 'America/New_York',
    });
    await call('POST', '/account/data-export', me.token);
    const request = await t.prisma.userDataExport.findFirstOrThrow({ where: { userId: me.id } });
    await t.app.get(DataExportBuilder).build(request.id);
    const stored = await t.prisma.userDataExport.findUniqueOrThrow({ where: { id: request.id } });
    const file = t.storage.privateObjects.get(stored.objectKey ?? '');
    const document = JSON.parse(file?.body.toString('utf8') ?? '{}') as {
      settings: { languageAndRegion: Record<string, unknown> | null };
    };
    expect(document.settings.languageAndRegion).toMatchObject({
      language: 'en-GB',
      timeFormat: '12h',
      dateFormat: 'weekday',
      weekStart: 'saturday',
      secondTimeZone: 'America/New_York',
    });
  });

  it('goes with the account', async () => {
    const me = await candidate();
    await call('PATCH', '/account/preferences', me.token, { timeFormat: '24h' });
    await t.prisma.user.delete({ where: { id: me.id } });
    expect(await t.prisma.userPreferences.count()).toBe(0);
  });
});

describe('cookie choices saved to the account', () => {
  it('saves the choices, keeps every one in the history and shows the latest', async () => {
    const me = await candidate();
    const first = await call('PUT', '/account/preferences/consent', me.token, {
      preferences: false,
      analytics: false,
      source: 'banner',
    });
    expect(first.statusCode).toBe(200);
    expect(data(first)).toMatchObject({
      cookies: { preferences: false, analytics: false },
      timeFormat: '12h',
    });

    await call('PUT', '/account/preferences/consent', me.token, {
      preferences: true,
      analytics: true,
      source: 'settings',
    });
    const read = data<{ cookies: unknown; consentUpdatedAt: string | null }>(
      await call('GET', '/account/preferences', me.token),
    );
    expect(read.cookies).toEqual({ preferences: true, analytics: true });
    expect(read.consentUpdatedAt).not.toBeNull();

    const history = await t.prisma.userConsentRecord.findMany({
      where: { userId: me.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(
      history.map(({ preferences, analytics, source }) => ({ preferences, analytics, source })),
    ).toEqual([
      { preferences: false, analytics: false, source: 'BANNER' },
      { preferences: true, analytics: true, source: 'SETTINGS' },
    ]);
  });

  it('keeps the language choices when the cookie choices change, and the other way round', async () => {
    const me = await candidate();
    await call('PATCH', '/account/preferences', me.token, { timeFormat: '24h' });
    await call('PUT', '/account/preferences/consent', me.token, {
      preferences: true,
      analytics: false,
      source: 'sign-in',
    });
    await call('PATCH', '/account/preferences', me.token, { weekStart: 'sunday' });
    expect(data(await call('GET', '/account/preferences', me.token))).toMatchObject({
      timeFormat: '24h',
      weekStart: 'sunday',
      cookies: { preferences: true, analytics: false },
    });
  });

  it('refuses a missing choice, an unknown source and other apps', async () => {
    const me = await candidate();
    for (const body of [
      { preferences: true, source: 'banner' },
      { preferences: true, analytics: 'yes', source: 'banner' },
      { preferences: true, analytics: true, source: 'email' },
      { preferences: true, analytics: true, source: 'banner', marketing: true },
    ]) {
      const response = await call('PUT', '/account/preferences/consent', me.token, body);
      expect(response.statusCode).toBe(400);
    }
    const elsewhere = await call(
      'PUT',
      '/account/preferences/consent',
      me.token,
      { preferences: true, analytics: true, source: 'banner' },
      { origin: 'https://evil.example.com', 'x-request-id': 'e2e-x' },
    );
    expect(elsewhere.statusCode).toBe(403);
    expect(
      (
        await call('PUT', '/account/preferences/consent', undefined, {
          preferences: true,
          analytics: true,
          source: 'banner',
        })
      ).statusCode,
    ).toBe(401);
    expect(await t.prisma.userConsentRecord.count()).toBe(0);
  });

  it('is part of Download your data, with the history', async () => {
    const me = await candidate();
    await call('PUT', '/account/preferences/consent', me.token, {
      preferences: true,
      analytics: false,
      source: 'banner',
    });
    await call('POST', '/account/data-export', me.token);
    const request = await t.prisma.userDataExport.findFirstOrThrow({ where: { userId: me.id } });
    await t.app.get(DataExportBuilder).build(request.id);
    const stored = await t.prisma.userDataExport.findUniqueOrThrow({ where: { id: request.id } });
    const file = t.storage.privateObjects.get(stored.objectKey ?? '');
    const document = JSON.parse(file?.body.toString('utf8') ?? '{}') as {
      settings: { cookies: unknown; cookieChoiceHistory: unknown[] };
    };
    expect(document.settings.cookies).toMatchObject({
      essential: true,
      preferences: true,
      analytics: false,
    });
    expect(document.settings.cookieChoiceHistory).toEqual([
      expect.objectContaining({ preferences: true, analytics: false, from: 'banner' }),
    ]);
  });
});
