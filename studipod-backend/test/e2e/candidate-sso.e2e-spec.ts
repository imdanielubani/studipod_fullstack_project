import type { LightMyRequestResponse } from 'fastify';
import type { SignInIdentity } from '../../src/integrations/sign-in-identity';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

const GOOGLE = '/api/v1/auth/oauth/google';
const FIREBASE = '/api/v1/auth/oauth/firebase';
const EMAIL = 'amara.okafor@example.com';

let t: TestApp;

function identity(overrides: Partial<SignInIdentity> = {}): SignInIdentity {
  return {
    provider: 'google',
    subject: 'google-sub-1',
    email: EMAIL,
    emailVerified: true,
    name: 'Amara Ngozi Okafor',
    ...overrides,
  };
}

/** A Google sign-in code the stand-in verifier accepts as `value`. */
function googleCode(name: string, value: SignInIdentity = identity()): string {
  t.google.codes.set(name, { ok: true, identity: value });
  return name;
}

/** A Firebase (Apple) ID token the stand-in verifier accepts as `value`. */
function appleToken(name: string, value: Partial<SignInIdentity> = {}): string {
  t.firebase.tokens.set(name, {
    ok: true,
    identity: identity({ provider: 'apple', subject: 'apple-sub-1', name: null, ...value }),
  });
  return name;
}

function post(url: string, payload: object, fromWebapp = true): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method: 'POST',
    url,
    headers: fromWebapp
      ? { origin: WEBAPP_ORIGIN, 'x-request-id': `e2e-${Math.random().toString(36).slice(2)}` }
      : {},
    payload,
  });
}

const withGoogle = (code: string, fromWebapp = true) => post(GOOGLE, { code }, fromWebapp);
const withApple = (idToken: string, fromWebapp = true) => post(FIREBASE, { idToken }, fromWebapp);

const error = (response: LightMyRequestResponse) =>
  response.json<{ error: { code: string; meta?: Record<string, unknown> } }>().error;

interface SessionBody {
  data: {
    candidate: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      emailVerified: boolean;
    };
  };
}

const candidateId = (response: LightMyRequestResponse) =>
  response.json<SessionBody>().data.candidate.id;

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);

afterAll(async () => {
  await t.app.close();
});

beforeEach(async () => {
  await resetState(t);
});

describe('POST /api/v1/auth/oauth/google', () => {
  it('creates a verified account on the first Google log in and starts a session', async () => {
    const response = await withGoogle(
      googleCode('first', identity({ email: ' Amara.Okafor@Example.com' })),
    );
    expect(response.statusCode).toBe(200);
    expect(response.json<SessionBody>().data.candidate).toMatchObject({
      email: EMAIL,
      firstName: 'Amara',
      lastName: 'Ngozi Okafor',
      emailVerified: true,
    });
    expect(String(response.headers['set-cookie'])).toContain('studipod_refresh=');
    const user = await t.prisma.user.findUniqueOrThrow({
      where: { email: EMAIL },
      include: { identities: true },
    });
    expect(user.passwordHash).toBeNull();
    expect(user.identities).toMatchObject([
      { provider: 'GOOGLE', providerSubject: 'google-sub-1' },
    ]);
  });

  it('logs the same Google account into the same StudiPod account next time', async () => {
    const first = await withGoogle(googleCode('first'));
    const again = await withGoogle(googleCode('again', identity({ email: 'changed@example.com' })));
    expect(candidateId(again)).toBe(candidateId(first));
    expect(await t.prisma.user.count()).toBe(1);
  });

  it('keeps a Google login linked earlier (same Google ID) working', async () => {
    const user = await t.prisma.user.create({
      data: {
        email: EMAIL,
        firstName: 'Amara',
        lastName: 'Okafor',
        emailVerifiedAt: new Date(),
        identities: {
          create: {
            provider: 'GOOGLE',
            providerSubject: 'google-sub-1',
            email: EMAIL,
            lastUsedAt: new Date(),
          },
        },
      },
    });
    const response = await withGoogle(googleCode('linked'));
    expect(response.statusCode).toBe(200);
    expect(candidateId(response)).toBe(user.id);
    expect(await t.prisma.userIdentity.count()).toBe(1);
  });

  it('refuses an email that already has a password account, as designed', async () => {
    await t.prisma.user.create({
      data: { email: EMAIL, firstName: 'A', lastName: 'O', passwordHash: await t.hasher.hash('x') },
    });
    const response = await withGoogle(googleCode('google'));
    expect(response.statusCode).toBe(409);
    expect(error(response)).toMatchObject({
      code: 'SSO_EMAIL_HAS_PASSWORD',
      meta: { email: EMAIL },
    });
    expect(await t.prisma.userIdentity.count()).toBe(0);
  });

  it('refuses a code Google does not accept', async () => {
    const response = await withGoogle('used-or-expired-code');
    expect(response.statusCode).toBe(401);
    expect(error(response)).toMatchObject({ code: 'SSO_FAILED', meta: { reason: 'INVALID_CODE' } });
    expect(await t.prisma.user.count()).toBe(0);
  });

  it.each([
    ['an invalid ID token', 'INVALID_TOKEN'],
    ['no email', 'NO_EMAIL'],
  ] as const)('refuses %s', async (_, reason) => {
    t.google.codes.set('refused', { ok: false, reason });
    const response = await withGoogle('refused');
    expect(response.statusCode).toBe(401);
    expect(error(response)).toMatchObject({ code: 'SSO_FAILED', meta: { reason } });
  });

  it('refuses an email Google has not verified', async () => {
    const response = await withGoogle(googleCode('unverified', identity({ emailVerified: false })));
    expect(error(response)).toMatchObject({
      code: 'SSO_FAILED',
      meta: { reason: 'EMAIL_NOT_VERIFIED' },
    });
    expect(await t.prisma.user.count()).toBe(0);
  });

  it('tells a suspended candidate', async () => {
    const first = await withGoogle(googleCode('first'));
    await t.prisma.user.update({
      where: { id: candidateId(first) },
      data: { status: 'SUSPENDED' },
    });
    const response = await withGoogle(googleCode('again'));
    expect(response.statusCode).toBe(403);
    expect(error(response).code).toBe('ACCOUNT_SUSPENDED');
  });

  it('answers 503 when Google sign-in is not configured', async () => {
    t.google.configured = false;
    const response = await withGoogle(googleCode('first'));
    expect(response.statusCode).toBe(503);
    expect(error(response).code).toBe('SSO_UNAVAILABLE');
  });

  it('answers 503 when Google cannot be reached', async () => {
    t.google.codes.set('offline', { ok: false, reason: 'UNREACHABLE' });
    const response = await withGoogle('offline');
    expect(response.statusCode).toBe(503);
    expect(error(response).code).toBe('SSO_UNAVAILABLE');
  });

  it('refuses a missing or oversized code', async () => {
    expect((await post(GOOGLE, {})).statusCode).toBe(400);
    expect((await withGoogle('x'.repeat(2049))).statusCode).toBe(400);
  });

  it('only accepts requests from the webapp', async () => {
    const response = await withGoogle(googleCode('first'), false);
    expect(response.statusCode).toBe(403);
    expect(await t.prisma.user.count()).toBe(0);
  });
});

describe('"email verified" email after Google or Apple', () => {
  const verifiedEmails = async (count: number) => {
    for (let tries = 0; tries < 50; tries += 1) {
      const sent = t.email
        .to(EMAIL)
        .filter((message) => message.tracking?.templateKey === 'candidate.account-verified');
      if (sent.length >= count) return sent;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return [];
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

  it('is sent once when Google creates the account, and not on later log ins', async () => {
    expect((await withGoogle(googleCode('first'))).statusCode).toBe(200);
    const [email] = await verifiedEmails(1);
    expect(email?.subject).toBe('Your StudiPod email is verified');
    expect(email?.text).toContain('http://localhost:3100/onboarding');

    await withGoogle(googleCode('again'));
    await withApple(appleToken('apple'));
    await settle();
    expect(
      t.email.to(EMAIL).filter((m) => m.tracking?.templateKey === 'candidate.account-verified'),
    ).toHaveLength(1);
  });

  it('is sent once when Apple verifies an existing unverified account, even in parallel', async () => {
    await t.prisma.user.create({
      data: { email: EMAIL, firstName: 'Amara', lastName: 'Okafor', emailVerifiedAt: null },
    });
    const responses = await Promise.all([
      withApple(appleToken('one')),
      withApple(appleToken('two')),
    ]);
    expect(responses.some((response) => response.statusCode === 200)).toBe(true);
    await verifiedEmails(1);
    await settle();
    expect(
      t.email.to(EMAIL).filter((m) => m.tracking?.templateKey === 'candidate.account-verified'),
    ).toHaveLength(1);
    expect(
      (await t.prisma.user.findUniqueOrThrow({ where: { email: EMAIL } })).emailVerifiedAt,
    ).not.toBeNull();
  });
});

describe('POST /api/v1/auth/oauth/firebase (Apple)', () => {
  it('creates an account on the first Apple log in, using the email as the first name', async () => {
    const response = await withApple(appleToken('apple'));
    expect(response.statusCode).toBe(200);
    expect(response.json<SessionBody>().data.candidate).toMatchObject({
      email: EMAIL,
      firstName: 'amara.okafor',
      lastName: '',
      emailVerified: true,
    });
    expect(await t.prisma.userIdentity.findFirstOrThrow({ select: { provider: true } })).toEqual({
      provider: 'APPLE',
    });
  });

  it('links Apple to an account created with Google (no password)', async () => {
    const google = await withGoogle(googleCode('google'));
    const apple = await withApple(appleToken('apple'));
    expect(apple.statusCode).toBe(200);
    expect(candidateId(apple)).toBe(candidateId(google));
    expect(await t.prisma.userIdentity.count()).toBe(2);
  });

  it('links Google to an account created with Apple (no password)', async () => {
    const apple = await withApple(appleToken('apple'));
    const google = await withGoogle(googleCode('google'));
    expect(candidateId(google)).toBe(candidateId(apple));
    expect(await t.prisma.userIdentity.count()).toBe(2);
  });

  it('refuses an invalid token', async () => {
    const response = await withApple('unknown-token');
    expect(response.statusCode).toBe(401);
    expect(error(response)).toMatchObject({
      code: 'SSO_FAILED',
      meta: { reason: 'INVALID_TOKEN' },
    });
  });

  it('passes on the verifier refusing a provider other than Apple (Google included)', async () => {
    t.firebase.tokens.set('google-through-firebase', { ok: false, reason: 'UNSUPPORTED_PROVIDER' });
    const response = await withApple('google-through-firebase');
    expect(error(response)).toMatchObject({
      code: 'SSO_FAILED',
      meta: { reason: 'UNSUPPORTED_PROVIDER' },
    });
  });

  it('answers 503 when Firebase is not configured', async () => {
    t.firebase.configured = false;
    const response = await withApple(appleToken('apple'));
    expect(response.statusCode).toBe(503);
    expect(error(response).code).toBe('SSO_UNAVAILABLE');
  });

  it('only accepts requests from the webapp', async () => {
    const response = await withApple(appleToken('apple'), false);
    expect(response.statusCode).toBe(403);
    expect(await t.prisma.user.count()).toBe(0);
  });
});
