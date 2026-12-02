import type { LightMyRequestResponse } from 'fastify';
import type { FirebaseIdentity } from '../../src/integrations/firebase/firebase-auth';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

const SSO = '/api/v1/auth/oauth/firebase';
const EMAIL = 'amara.okafor@example.com';

let t: TestApp;

function identity(overrides: Partial<FirebaseIdentity> = {}): FirebaseIdentity {
  return {
    provider: 'google',
    subject: 'google-sub-1',
    email: EMAIL,
    emailVerified: true,
    name: 'Amara Ngozi Okafor',
    ...overrides,
  };
}

function token(name: string, value: FirebaseIdentity): string {
  t.firebase.tokens.set(name, { ok: true, identity: value });
  return name;
}

function logIn(idToken: string, fromWebapp = true): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method: 'POST',
    url: SSO,
    headers: fromWebapp
      ? { origin: WEBAPP_ORIGIN, 'x-request-id': `e2e-${Math.random().toString(36).slice(2)}` }
      : {},
    payload: { idToken },
  });
}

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

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);

afterAll(async () => {
  await t.app.close();
});

beforeEach(async () => {
  await resetState(t);
});

describe('POST /api/v1/auth/oauth/firebase', () => {
  it('creates a verified account on the first Google log in and starts a session', async () => {
    const response = await logIn(token('first', identity({ email: ' Amara.Okafor@Example.com' })));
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
    const first = await logIn(token('first', identity()));
    const again = await logIn(token('again', identity({ email: 'changed@example.com' })));
    expect(again.json<SessionBody>().data.candidate.id).toBe(
      first.json<SessionBody>().data.candidate.id,
    );
    expect(await t.prisma.user.count()).toBe(1);
  });

  it('links Apple to an account created with Google (no password)', async () => {
    const google = await logIn(token('google', identity()));
    const apple = await logIn(
      token('apple', identity({ provider: 'apple', subject: 'apple-sub-1', name: null })),
    );
    expect(apple.statusCode).toBe(200);
    expect(apple.json<SessionBody>().data.candidate.id).toBe(
      google.json<SessionBody>().data.candidate.id,
    );
    expect(await t.prisma.userIdentity.count()).toBe(2);
  });

  it('refuses an email that already has a password account, as designed', async () => {
    await t.prisma.user.create({
      data: { email: EMAIL, firstName: 'A', lastName: 'O', passwordHash: await t.hasher.hash('x') },
    });
    const response = await logIn(token('google', identity()));
    expect(response.statusCode).toBe(409);
    expect(error(response)).toMatchObject({
      code: 'SSO_EMAIL_HAS_PASSWORD',
      meta: { email: EMAIL },
    });
    expect(await t.prisma.userIdentity.count()).toBe(0);
  });

  it('uses the email as the first name when the provider gives no name', async () => {
    const response = await logIn(token('apple', identity({ provider: 'apple', name: null })));
    expect(response.json<SessionBody>().data.candidate).toMatchObject({
      firstName: 'amara.okafor',
      lastName: '',
    });
  });

  it.each([['an invalid token', 'unknown-token', 'INVALID_TOKEN']])(
    'refuses %s',
    async (_, idToken, reason) => {
      const response = await logIn(idToken);
      expect(response.statusCode).toBe(401);
      expect(error(response)).toMatchObject({ code: 'SSO_FAILED', meta: { reason } });
    },
  );

  it('refuses an email the provider has not verified', async () => {
    const response = await logIn(token('unverified', identity({ emailVerified: false })));
    expect(error(response)).toMatchObject({
      code: 'SSO_FAILED',
      meta: { reason: 'EMAIL_NOT_VERIFIED' },
    });
    expect(await t.prisma.user.count()).toBe(0);
  });

  it('passes on the verifier refusing a provider other than Google or Apple', async () => {
    t.firebase.tokens.set('password-provider', { ok: false, reason: 'UNSUPPORTED_PROVIDER' });
    const response = await logIn('password-provider');
    expect(error(response)).toMatchObject({
      code: 'SSO_FAILED',
      meta: { reason: 'UNSUPPORTED_PROVIDER' },
    });
  });

  it('tells a suspended candidate', async () => {
    const first = await logIn(token('first', identity()));
    await t.prisma.user.update({
      where: { id: first.json<SessionBody>().data.candidate.id },
      data: { status: 'SUSPENDED' },
    });
    const response = await logIn(token('again', identity()));
    expect(response.statusCode).toBe(403);
    expect(error(response).code).toBe('ACCOUNT_SUSPENDED');
  });

  it('answers 503 when Firebase is not configured', async () => {
    t.firebase.configured = false;
    const response = await logIn(token('first', identity()));
    expect(response.statusCode).toBe(503);
    expect(error(response).code).toBe('SSO_UNAVAILABLE');
  });

  it('only accepts requests from the webapp', async () => {
    const response = await logIn(token('first', identity()), false);
    expect(response.statusCode).toBe(403);
    expect(await t.prisma.user.count()).toBe(0);
  });
});
