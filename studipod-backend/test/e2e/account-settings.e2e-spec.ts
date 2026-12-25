import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import type { Prisma } from '../../src/database/prisma/generated/client';
import { DataExportBuilder } from '../../src/modules/data-export/data-export-builder.service';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

// Settings › Personal information, Password & security, Connected accounts and Download your
// data (src/gateway/account), and what Users › a profile shows about them.

const API = '/api/v1';
const EMAIL = 'amara.okafor@example.com';
const NEW_EMAIL = 'amara.okafor@gmail.com';
const PASSWORD = 'Harbour#Lantern92';
const NEW_PASSWORD = 'Copper!Meadow47';
const ADMIN = 'grace.hopper@studipod.com';
const ADMIN_PASSWORD = 'violet-harbour-lantern-92';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const context = (userAgent: string | null) => ({
  ipAddress: '203.0.113.7',
  userAgent,
  requestId: 'e2e',
  location: 'London, GB',
});

let t: TestApp;

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

function call(
  method: Method,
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

async function candidate(
  options: { password?: boolean; answers?: Prisma.InputJsonObject } = {},
): Promise<{ id: string; token: string; sessionId: string }> {
  const user = await t.prisma.user.create({
    data: {
      email: EMAIL,
      firstName: 'Amara',
      lastName: 'Okafor',
      emailVerifiedAt: new Date(),
      passwordHash: options.password === false ? null : await t.hasher.hash(PASSWORD),
      ...(options.answers
        ? {
            onboarding: {
              create: { answers: options.answers, completedSteps: [], answeredSteps: [] },
            },
          }
        : {}),
    },
  });
  return signIn(user.id, 'Mozilla/5.0 (Macintosh) Chrome/131.0 Safari/537.36');
}

async function signIn(
  userId: string,
  userAgent: string | null,
): Promise<{ id: string; token: string; sessionId: string }> {
  const user = await t.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const issued = await t.app
    .get(CandidateSessionService)
    .start(user, context(userAgent), { persistent: true });
  const session = await t.prisma.userSession.findFirstOrThrow({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
  return { id: user.id, token: issued.view.accessToken, sessionId: session.id };
}

/** Emails are rendered and sent in the background; wait for them. */
async function emailsTo(address: string, count = 1): Promise<{ subject: string; text: string }[]> {
  for (let tries = 0; tries < 100; tries += 1) {
    const sent = t.email.to(address);
    if (sent.length >= count) return sent;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Expected ${count} email(s)`);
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

describe('personal information', () => {
  it('needs the candidate access token', async () => {
    expect((await call('GET', '/account')).statusCode).toBe(401);
  });

  it('saves names and a mobile number read with the home country', async () => {
    const me = await candidate({ answers: { location: { homeCountry: 'GB' } } });
    const saved = await call('PATCH', '/account', me.token, {
      firstName: ' Ama ',
      mobile: '07700 900123',
    });
    expect(saved.statusCode).toBe(200);
    expect(data(saved)).toMatchObject({
      firstName: 'Ama',
      mobile: '+447700900123',
      homeCountry: 'GB',
      hasPassword: true,
      candidate: { firstName: 'Ama' },
    });
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'candidate.account.details_changed' },
    });
    expect(JSON.stringify(audit.metadata)).not.toContain('7700');

    const cleared = await call('PATCH', '/account', me.token, { mobile: null });
    expect(data<{ mobile: null }>(cleared).mobile).toBeNull();
  });

  it('refuses an unreadable number and an empty name', async () => {
    const me = await candidate();
    const bad = await call('PATCH', '/account', me.token, { mobile: '07700 900123' });
    expect(bad.statusCode).toBe(400);
    expect(errorOf(bad).code).toBe('MOBILE_INVALID');
    const empty = await call('PATCH', '/account', me.token, { firstName: '   ' });
    expect(errorOf(empty).code).toBe('VALIDATION_FAILED');
  });
});

describe('change email', () => {
  it('changes only when the link is opened, then logs out the other devices', async () => {
    const me = await candidate();
    const phone = await signIn(me.id, IPHONE);

    const wrong = await call('POST', '/account/email-change', me.token, {
      newEmail: NEW_EMAIL,
      password: 'nope',
    });
    expect(errorOf(wrong).code).toBe('PASSWORD_INCORRECT');

    const sent = await call('POST', '/account/email-change', me.token, {
      newEmail: NEW_EMAIL,
      password: PASSWORD,
    });
    expect(sent.statusCode).toBe(202);
    expect(data(sent)).toMatchObject({ email: NEW_EMAIL });
    const [link] = await emailsTo(NEW_EMAIL);
    const [notice] = await emailsTo(EMAIL);
    expect(link?.subject).toBe('Confirm your new StudiPod email');
    expect(notice?.text).toContain('a•••@g•••.com');
    expect(notice?.text).not.toContain(NEW_EMAIL);
    const token = /confirm-email\?token=([A-Za-z0-9_-]+)/.exec(link?.text ?? '')?.[1] ?? '';
    const stored = await t.prisma.userEmailChange.findUniqueOrThrow({ where: { userId: me.id } });
    expect(stored.tokenDigest).not.toContain(token);

    const account = await call('GET', '/account', me.token);
    expect(data(account)).toMatchObject({ email: EMAIL, pendingEmail: { email: NEW_EMAIL } });

    const opened = await call('POST', '/account/email-change/confirm', me.token, { token });
    expect(opened.statusCode).toBe(200);
    expect(data(opened)).toEqual({ email: NEW_EMAIL, sessionsEnded: 1 });
    const user = await t.prisma.user.findUniqueOrThrow({ where: { id: me.id } });
    expect(user.email).toBe(NEW_EMAIL);
    expect(user.emailVerifiedAt).not.toBeNull();
    expect((await call('GET', '/account', phone.token)).statusCode).toBe(401);
    expect((await call('GET', '/account', me.token)).statusCode).toBe(200);

    const again = await call('POST', '/account/email-change/confirm', undefined, { token });
    expect(again.statusCode).toBe(410);
    expect(errorOf(again).code).toBe('EMAIL_CHANGE_LINK_INVALID');
  });

  it('resends after a minute, cancels, and refuses a taken address', async () => {
    const me = await candidate();
    await t.prisma.user.create({
      data: { email: 'taken@example.com', firstName: 'Sam', lastName: 'Adeyemi' },
    });
    const taken = await call('POST', '/account/email-change', me.token, {
      newEmail: 'taken@example.com',
      password: PASSWORD,
    });
    expect(errorOf(taken).code).toBe('EMAIL_ALREADY_REGISTERED');

    await call('POST', '/account/email-change', me.token, {
      newEmail: NEW_EMAIL,
      password: PASSWORD,
    });
    const early = await call('POST', '/account/email-change/resend', me.token);
    expect(errorOf(early).code).toBe('RESEND_TOO_SOON');
    await t.prisma.userEmailChange.update({
      where: { userId: me.id },
      data: { sentAt: new Date(Date.now() - 61_000) },
    });
    expect((await call('POST', '/account/email-change/resend', me.token)).statusCode).toBe(200);

    expect((await call('DELETE', '/account/email-change', me.token)).statusCode).toBe(204);
    expect(errorOf(await call('DELETE', '/account/email-change', me.token)).code).toBe(
      'NO_EMAIL_CHANGE',
    );
  });

  it('asks accounts without a password to set one first', async () => {
    const me = await candidate({ password: false });
    const refused = await call('POST', '/account/email-change', me.token, { newEmail: NEW_EMAIL });
    expect(errorOf(refused).code).toBe('EMAIL_CHANGE_NEEDS_PASSWORD');
  });
});

describe('password and devices', () => {
  it('changes the password, keeps this device and emails the owner', async () => {
    const me = await candidate();
    const other = await signIn(me.id, IPHONE);
    const weak = await call('POST', '/account/password', me.token, {
      currentPassword: PASSWORD,
      newPassword: 'short',
    });
    expect(errorOf(weak).code).toBe('VALIDATION_FAILED');
    const changed = await call('POST', '/account/password', me.token, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    expect(changed.statusCode).toBe(200);
    expect(data(changed)).toMatchObject({ sessionsEnded: 1 });
    expect((await call('GET', '/account', other.token)).statusCode).toBe(401);
    const [email] = await emailsTo(EMAIL);
    expect(email?.subject).toBe('Your StudiPod password was changed');
    expect(email?.text).toContain('Every other device has been logged out.');
  });

  it('lists devices without IP addresses, logs one out and every other one', async () => {
    const me = await candidate();
    const phone = await signIn(me.id, IPHONE);
    await signIn(me.id, null);
    const listed = await call('GET', '/account/sessions', me.token);
    const devices = data<{ id: string; device: string; isCurrent: boolean }[]>(listed);
    expect(devices).toHaveLength(3);
    expect(devices[0]).toMatchObject({ id: me.sessionId, isCurrent: true });
    expect(devices.map((device) => device.device)).toContain('Safari on iPhone');
    expect(listed.body).not.toContain('203.0.113');

    const self = await call('DELETE', `/account/sessions/${me.sessionId}`, me.token);
    expect(errorOf(self).code).toBe('CURRENT_SESSION');
    expect(
      (await call('DELETE', `/account/sessions/${phone.sessionId}`, me.token)).statusCode,
    ).toBe(204);
    const others = await call('POST', '/account/sessions/sign-out-others', me.token);
    expect(data(others)).toEqual({ ended: 1 });
    expect(data<unknown[]>(await call('GET', '/account/sessions', me.token))).toHaveLength(1);
  });
});

describe('connected accounts', () => {
  it('connects Google while signed in, refuses one used elsewhere and keeps the last way in', async () => {
    const me = await candidate({ password: false });
    t.google.codes.set('mine', {
      ok: true,
      identity: {
        provider: 'google',
        subject: 'g-1',
        email: 'amara@gmail.com',
        emailVerified: true,
        name: null,
      },
    });
    t.google.codes.set('theirs', {
      ok: true,
      identity: {
        provider: 'google',
        subject: 'g-2',
        email: 'sam@gmail.com',
        emailVerified: true,
        name: null,
      },
    });
    const someone = await t.prisma.user.create({
      data: { email: 'sam@example.com', firstName: 'Sam', lastName: 'Adeyemi' },
    });
    await t.prisma.userIdentity.create({
      data: {
        userId: someone.id,
        provider: 'GOOGLE',
        providerSubject: 'g-2',
        email: 'sam@gmail.com',
        lastUsedAt: new Date(),
      },
    });

    const linked = await call('POST', '/account/sign-in-methods/google', me.token, {
      code: 'mine',
    });
    expect(linked.statusCode).toBe(200);
    const methods = data<{ hasPassword: boolean; linked: { id: string; provider: string }[] }>(
      linked,
    );
    expect(methods).toMatchObject({
      hasPassword: false,
      linked: [{ provider: 'google', email: 'amara@gmail.com' }],
    });
    expect((await emailsTo(EMAIL))[0]?.subject).toBe('Google is now connected to StudiPod');

    const used = await call('POST', '/account/sign-in-methods/google', me.token, {
      code: 'theirs',
    });
    expect(errorOf(used).code).toBe('IDENTITY_IN_USE');

    // A second Google account nobody uses: still one Google account per StudiPod account.
    t.google.codes.set('second', {
      ok: true,
      identity: {
        provider: 'google',
        subject: 'g-3',
        email: 'amara.second@gmail.com',
        emailVerified: true,
        name: null,
      },
    });
    const second = await call('POST', '/account/sign-in-methods/google', me.token, {
      code: 'second',
    });
    expect(errorOf(second).code).toBe('PROVIDER_ALREADY_LINKED');

    const last = await call(
      'DELETE',
      `/account/sign-in-methods/${methods.linked[0]?.id}`,
      me.token,
    );
    expect(errorOf(last).code).toBe('LAST_SIGN_IN_METHOD');
  });

  it('refuses a Google account that logs in to someone else', async () => {
    const me = await candidate();
    const someone = await t.prisma.user.create({
      data: { email: 'sam@example.com', firstName: 'Sam', lastName: 'Adeyemi' },
    });
    await t.prisma.userIdentity.create({
      data: {
        userId: someone.id,
        provider: 'GOOGLE',
        providerSubject: 'g-2',
        email: 'sam@gmail.com',
        lastUsedAt: new Date(),
      },
    });
    t.google.codes.set('theirs', {
      ok: true,
      identity: {
        provider: 'google',
        subject: 'g-2',
        email: 'sam@gmail.com',
        emailVerified: true,
        name: null,
      },
    });
    const used = await call('POST', '/account/sign-in-methods/google', me.token, {
      code: 'theirs',
    });
    expect(used.statusCode).toBe(409);
    expect(errorOf(used).code).toBe('IDENTITY_IN_USE');
  });
});

describe('connected accounts › which log-in rows show', () => {
  type Methods = { hasPassword: boolean; providers: string[]; linked: { id: string }[] };
  const identity = (provider: 'google' | 'apple', subject: string) =>
    ({
      ok: true,
      identity: {
        provider,
        subject,
        email: `${subject}@example.net`,
        emailVerified: true,
        name: null,
      },
    }) as const;

  it('offers both to an email and password account, then only the one it connected', async () => {
    const me = await candidate();
    const before = data<Methods>(await call('GET', '/account/sign-in-methods', me.token));
    expect(before.providers).toEqual(['apple', 'google']);

    t.google.codes.set('mine', identity('google', 'g-1'));
    const linked = await call('POST', '/account/sign-in-methods/google', me.token, {
      code: 'mine',
    });
    expect(data<Methods>(linked).providers).toEqual(['google']);

    // Apple isn't offered any more, and the API refuses it too.
    t.firebase.tokens.set('apple-token', identity('apple', 'a-1'));
    const apple = await call('POST', '/account/sign-in-methods/apple', me.token, {
      idToken: 'apple-token',
    });
    expect(apple.statusCode).toBe(409);
    expect(errorOf(apple).code).toBe('OTHER_PROVIDER_LINKED');
  });

  it('shows a Google account only Google and an Apple account only Apple', async () => {
    const me = await candidate({ password: false });
    await t.prisma.userIdentity.create({
      data: {
        userId: me.id,
        provider: 'APPLE',
        providerSubject: 'a-9',
        email: 'amara@privaterelay.appleid.com',
        lastUsedAt: new Date(),
      },
    });
    const methods = data<Methods>(await call('GET', '/account/sign-in-methods', me.token));
    expect(methods).toMatchObject({ hasPassword: false, providers: ['apple'] });

    await t.prisma.userIdentity.updateMany({
      where: { userId: me.id },
      data: { provider: 'GOOGLE', providerSubject: 'g-9' },
    });
    const google = data<Methods>(await call('GET', '/account/sign-in-methods', me.token));
    expect(google.providers).toEqual(['google']);
  });

  it('shows both when an account already has both, and one can still be disconnected', async () => {
    const me = await candidate({ password: false });
    for (const [provider, subject] of [
      ['GOOGLE', 'g-5'],
      ['APPLE', 'a-5'],
    ] as const) {
      await t.prisma.userIdentity.create({
        data: {
          userId: me.id,
          provider,
          providerSubject: subject,
          email: `${subject}@example.net`,
          lastUsedAt: new Date(),
        },
      });
    }
    const both = data<Methods>(await call('GET', '/account/sign-in-methods', me.token));
    expect(both.providers).toEqual(['apple', 'google']);
    const removed = await call(
      'DELETE',
      `/account/sign-in-methods/${both.linked[0]?.id}`,
      me.token,
    );
    expect(removed.statusCode).toBe(200);
    const left = data<Methods>(removed);
    expect(left.providers).toHaveLength(1);
    // The last way in stays.
    const last = await call('DELETE', `/account/sign-in-methods/${left.linked[0]?.id}`, me.token);
    expect(errorOf(last).code).toBe('LAST_SIGN_IN_METHOD');
  });
});

describe('download your data', () => {
  it('builds the file once a day, emails a 7-day link and shows it in Settings', async () => {
    const me = await candidate();
    expect(data(await call('GET', '/account/data-export', me.token))).toMatchObject({
      status: 'none',
    });

    const requested = await call('POST', '/account/data-export', me.token);
    expect(requested.statusCode).toBe(202);
    const { requestedAt } = data<{ requestedAt: string }>(requested);
    expect(data(requested)).toMatchObject({ status: 'preparing' });
    const again = await call('POST', '/account/data-export', me.token);
    expect(again.statusCode).toBe(429);
    expect(errorOf(again).code).toBe('DATA_EXPORT_TOO_SOON');

    const request = await t.prisma.userDataExport.findFirstOrThrow({ where: { userId: me.id } });
    await expect(t.app.get(DataExportBuilder).build(request.id)).resolves.toBe('ready');
    const stored = await t.prisma.userDataExport.findUniqueOrThrow({ where: { id: request.id } });
    expect(stored.objectKey).toMatch(/^data-exports\/[A-Za-z0-9_-]+\.json$/);
    expect(stored.objectKey).not.toContain(me.id);
    const file = t.storage.privateObjects.get(stored.objectKey ?? '');
    const document = JSON.parse(file?.body.toString('utf8') ?? '{}') as {
      account: { email: string };
    };
    expect(document.account.email).toBe(EMAIL);
    expect(file?.body.toString('utf8')).not.toContain('argon2');
    expect(stored.expiresAt?.getTime()).toBe((stored.readyAt?.getTime() ?? 0) + 7 * 86_400_000);
    const [email] = await emailsTo(EMAIL);
    expect(email?.subject).toBe('Your StudiPod data is ready');

    const ready = data<{ status: string; download: { url: string } | null; requestedAt: string }>(
      await call('GET', '/account/data-export', me.token),
    );
    expect(ready).toMatchObject({ status: 'ready', requestedAt });
    expect(ready.download?.url).toContain('data-exports/');
  });

  it('deletes files whose 7 days are up', async () => {
    const me = await candidate();
    await call('POST', '/account/data-export', me.token);
    const request = await t.prisma.userDataExport.findFirstOrThrow({ where: { userId: me.id } });
    const builder = t.app.get(DataExportBuilder);
    await builder.build(request.id);
    const later = new Date(Date.now() + 8 * 86_400_000);
    await expect(builder.sweep(later)).resolves.toEqual({ built: 0, expired: 1 });
    const swept = await t.prisma.userDataExport.findUniqueOrThrow({ where: { id: request.id } });
    expect(swept).toMatchObject({ status: 'EXPIRED', objectKey: null });
    expect(t.storage.privateObjects.size).toBe(0);
  });
});

describe('Users › a profile', () => {
  async function adminToken(): Promise<string> {
    await seedAdministrator(t, { email: ADMIN, password: ADMIN_PASSWORD });
    const challenge = await call(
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
        challengeId: data<{ challengeId: string }>(challenge).challengeId,
        code: t.email.lastCodeFor(ADMIN),
      },
      DASHBOARD_ORIGIN,
    );
    return data<{ accessToken: string }>(verified).accessToken;
  }

  it('shows the mobile number masked, the waiting email, connected accounts and data requests', async () => {
    const me = await candidate({ answers: { location: { homeCountry: 'NG' } } });
    await call('PATCH', '/account', me.token, { mobile: '0803 123 4214' });
    await call('POST', '/account/email-change', me.token, {
      newEmail: NEW_EMAIL,
      password: PASSWORD,
    });
    await call('POST', '/account/data-export', me.token);
    const token = await adminToken();
    const profile = await call('GET', `/admin/users/${me.id}`, token, undefined, DASHBOARD_ORIGIN);
    expect(profile.statusCode).toBe(200);
    const view = data<{
      contact: { maskedPhone: string };
      account: { pendingEmailChange: { maskedEmail: string }; dataExports: { status: string }[] };
    }>(profile);
    expect(view.contact.maskedPhone).toBe('+234 ••• 4214');
    expect(view.account.pendingEmailChange.maskedEmail).toBe('a•••@g•••.com');
    expect(view.account.dataExports).toEqual([expect.objectContaining({ status: 'preparing' })]);
    expect(profile.body).not.toContain(NEW_EMAIL);
    expect(profile.body).not.toContain('8031234214');
  });

  it('signs a candidate out of every device with a reason and the emailed code', async () => {
    const me = await candidate();
    await signIn(me.id, IPHONE);
    const token = await adminToken();
    const started = await call(
      'POST',
      `/admin/users/${me.id}/actions`,
      token,
      { action: 'sign-out-everywhere', reason: 'They lost their phone' },
      DASHBOARD_ORIGIN,
    );
    expect(started.statusCode).toBe(201);
    const code = t.email
      .to(ADMIN)
      .map((message) => /to confirm .+ is (\d{6})\./.exec(message.text)?.[1])
      .filter(Boolean)
      .at(-1);
    const confirmed = await call(
      'POST',
      `/admin/users/actions/${data<{ challengeId: string }>(started).challengeId}/confirm`,
      token,
      { code },
      DASHBOARD_ORIGIN,
    );
    expect(confirmed.statusCode).toBe(200);
    expect(data(confirmed)).toMatchObject({ action: 'sign-out-everywhere', sessionsEnded: 2 });
    expect((await call('GET', '/account', me.token)).statusCode).toBe(401);
    const audit = await t.prisma.auditLog.findFirstOrThrow({
      where: { action: 'admin.users.signed_out_everywhere' },
    });
    expect(audit.metadata).toMatchObject({ userId: me.id, reason: 'They lost their phone' });
  });
});

describe('OpenAPI document', () => {
  it('documents every account settings route with its tag and bearer token', () => {
    type Op = { tags?: string[]; security?: unknown[]; responses: Record<string, unknown> };
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const routes: ReadonlyArray<
      readonly [string, 'get' | 'post' | 'patch' | 'put' | 'delete', string, string]
    > = [
      ['account', 'get', '200', 'Account settings'],
      ['account', 'patch', '200', 'Account settings'],
      ['account/email-change', 'post', '202', 'Account settings'],
      ['account/email-change', 'delete', '204', 'Account settings'],
      ['account/email-change/resend', 'post', '200', 'Account settings'],
      ['account/email-change/confirm', 'post', '200', 'Account settings'],
      ['account/password', 'post', '200', 'Account settings'],
      ['account/sessions', 'get', '200', 'Account settings'],
      ['account/sessions/{sessionId}', 'delete', '204', 'Account settings'],
      ['account/sessions/sign-out-others', 'post', '200', 'Account settings'],
      ['account/sign-in-methods', 'get', '200', 'Account settings'],
      ['account/sign-in-methods/google', 'post', '200', 'Account settings'],
      ['account/sign-in-methods/apple', 'post', '200', 'Account settings'],
      ['account/sign-in-methods/{identityId}', 'delete', '200', 'Account settings'],
      ['account/preferences', 'get', '200', 'Account settings'],
      ['account/preferences', 'patch', '200', 'Account settings'],
      ['account/preferences/consent', 'put', '200', 'Account settings'],
      ['account/data-export', 'get', '200', 'Download your data'],
      ['account/data-export', 'post', '202', 'Download your data'],
    ];
    for (const [path, method, status, tag] of routes) {
      const op = (document.paths[`/api/v1/${path}`] as Record<string, Op> | undefined)?.[method];
      if (!op) throw new Error(`${method.toUpperCase()} ${path} is not documented`);
      expect(op.tags).toEqual([tag]);
      expect(Object.keys(op.responses)).toContain(status);
      if (path !== 'account/email-change/confirm') {
        expect(op.security).toEqual([{ candidateAccessToken: [] }]);
      }
    }
  });
});
