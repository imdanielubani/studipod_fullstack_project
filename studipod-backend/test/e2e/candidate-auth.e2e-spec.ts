import type { LightMyRequestResponse } from 'fastify';
import { JwtService } from '@nestjs/jwt';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

const REFRESH = '/api/v1/auth/refresh';
const REFRESH_COOKIE = 'studipod_refresh';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };

let t: TestApp;
let sessions: CandidateSessionService;

interface CandidateSessionBody {
  data: {
    accessToken: string;
    accessTokenExpiresAt: string;
    candidate: {
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      emailVerified: boolean;
      onboardingCompleted: boolean;
    };
  };
}

function refresh(
  cookie?: string,
  { fromWebapp = true }: { fromWebapp?: boolean } = {},
): Promise<LightMyRequestResponse> {
  const headers: Record<string, string> = {};
  if (fromWebapp) {
    headers.origin = WEBAPP_ORIGIN;
    headers['x-request-id'] = `e2e-${Math.random().toString(36).slice(2, 10)}`;
  }
  if (cookie) headers.cookie = `${REFRESH_COOKIE}=${cookie}`;
  return t.app.inject({ method: 'POST', url: REFRESH, headers });
}

function setCookie(response: LightMyRequestResponse): { value: string; raw: string } | null {
  const header = response.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header : header ? [String(header)] : [];
  const raw = cookies.find((cookie) => cookie.startsWith(`${REFRESH_COOKIE}=`));
  if (!raw) return null;
  return { value: raw.slice(REFRESH_COOKIE.length + 1).split(';')[0] ?? '', raw };
}

function errorCode(response: LightMyRequestResponse): string {
  return response.json<{ error: { code: string } }>().error.code;
}

/** A candidate who has logged in (Log in is not built yet, so the session starts directly). */
async function signedInCandidate(
  overrides: { persistent?: boolean; onboarded?: boolean; verified?: boolean } = {},
): Promise<{ userId: string; cookie: string }> {
  const user = await t.prisma.user.create({
    data: {
      email: 'amara.okafor@example.com',
      firstName: 'Amara',
      lastName: 'Okafor',
      emailVerifiedAt: overrides.verified === false ? null : new Date(),
      onboardingCompletedAt: overrides.onboarded ? new Date() : null,
    },
  });
  const issued = await sessions.start(user, CONTEXT, {
    persistent: overrides.persistent ?? true,
  });
  return { userId: user.id, cookie: issued.refreshToken };
}

beforeAll(async () => {
  t = await createTestApp();
  sessions = t.app.get(CandidateSessionService);
}, 60_000);

afterAll(async () => {
  await t.app.close();
});

beforeEach(async () => {
  await resetState(t);
});

describe('POST /api/v1/auth/refresh (splash screen)', () => {
  it('answers 401 and clears the cookie when there is no session', async () => {
    const response = await refresh();
    expect(response.statusCode).toBe(401);
    expect(errorCode(response)).toBe('UNAUTHENTICATED');
    expect(setCookie(response)?.raw).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);

    const unknown = await refresh('not-a-real-token');
    expect(unknown.statusCode).toBe(401);
  });

  it('restores the session, rotates the cookie and returns the candidate', async () => {
    const { userId, cookie } = await signedInCandidate({ onboarded: false });

    const response = await refresh(cookie);
    expect(response.statusCode).toBe(200);
    const { data } = response.json<CandidateSessionBody>();
    expect(data.candidate).toEqual({
      id: userId,
      email: 'amara.okafor@example.com',
      firstName: 'Amara',
      lastName: 'Okafor',
      emailVerified: true,
      onboardingCompleted: false,
      homeIntroSeen: false,
      plan: 'free',
    });
    expect(new Date(data.accessTokenExpiresAt).getTime()).toBeGreaterThan(Date.now());

    const rotated = setCookie(response);
    expect(rotated?.value).toBeTruthy();
    expect(rotated?.value).not.toBe(cookie);
    expect(rotated?.raw).toContain('HttpOnly');
    expect(rotated?.raw).toContain('SameSite=Strict');
    expect(rotated?.raw).toContain('Path=/api/v1/auth');
    expect(rotated?.raw).toMatch(/Max-Age=2592000/);

    const user = await t.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.lastActiveAt).not.toBeNull();
  });

  it('issues a candidate-audience access token that admin routes refuse', async () => {
    const { userId, cookie } = await signedInCandidate();
    const { accessToken } = (await refresh(cookie)).json<CandidateSessionBody>().data;

    const claims = t.app.get(JwtService).decode<Record<string, unknown>>(accessToken);
    expect(claims).toMatchObject({ sub: userId, aud: 'studipod-webapp', iss: 'studipod-api' });
    expect(typeof claims.sid).toBe('string');

    const admin = await t.app.inject({
      method: 'GET',
      url: '/api/v1/admin/test-probe/dashboard',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(admin.statusCode).toBe(401);
  });

  it('reports onboarding and email verification as stored', async () => {
    const { cookie } = await signedInCandidate({ onboarded: true, verified: false });
    const { candidate } = (await refresh(cookie)).json<CandidateSessionBody>().data;
    expect(candidate.onboardingCompleted).toBe(true);
    expect(candidate.emailVerified).toBe(false);
  });

  it('keeps a session-only cookie when "Keep me logged in" was off', async () => {
    const { cookie } = await signedInCandidate({ persistent: false });
    const raw = setCookie(await refresh(cookie))?.raw ?? '';
    expect(raw).toContain('HttpOnly');
    expect(raw).not.toMatch(/Max-Age|Expires/);
  });

  it('only accepts requests from an allowed webapp origin with a request ID', async () => {
    const { cookie } = await signedInCandidate();
    const crossSite = await refresh(cookie, { fromWebapp: false });
    expect(crossSite.statusCode).toBe(403);
    expect(errorCode(crossSite)).toBe('FORBIDDEN');

    const otherOrigin = await t.app.inject({
      method: 'POST',
      url: REFRESH,
      headers: {
        origin: 'https://evil.test',
        'x-request-id': 'e2e-evil',
        cookie: `${REFRESH_COOKIE}=${cookie}`,
      },
    });
    expect(otherOrigin.statusCode).toBe(403);
    // The refused requests did not use up the token.
    expect((await refresh(cookie)).statusCode).toBe(200);
  });

  it('lets two tabs start together once, but not a third use of the same token', async () => {
    const { cookie } = await signedInCandidate();
    const [first, second] = await Promise.all([refresh(cookie), refresh(cookie)]);
    expect([first.statusCode, second.statusCode]).toEqual([200, 200]);
    expect((await refresh(cookie)).statusCode).toBe(401);
  });

  it('revokes the whole session when a rotated token is presented again', async () => {
    const { cookie } = await signedInCandidate();
    const rotated = setCookie(await refresh(cookie))?.value ?? '';

    // Move the rotation outside the grace window that covers two tabs starting together.
    await t.prisma.userRefreshToken.updateMany({
      where: { replacedAt: { not: null } },
      data: { replacedAt: new Date(Date.now() - 60_000) },
    });
    expect((await refresh(cookie)).statusCode).toBe(401);
    expect((await refresh(rotated)).statusCode).toBe(401);
    const session = await t.prisma.userSession.findFirstOrThrow();
    expect(session.revokedReason).toBe('token-reuse');
  });

  it('keeps the cookie on a server error so the webapp can retry', async () => {
    const { cookie } = await signedInCandidate();
    const spy = jest.spyOn(sessions, 'refresh').mockRejectedValueOnce(new Error('database down'));
    try {
      const failed = await refresh(cookie);
      expect(failed.statusCode).toBe(500);
      expect(setCookie(failed)).toBeNull();
    } finally {
      spy.mockRestore();
    }
    expect((await refresh(cookie)).statusCode).toBe(200);
  });

  it('accepts the retry of a rotated token whose response never arrived', async () => {
    const { cookie } = await signedInCandidate();
    expect((await refresh(cookie)).statusCode).toBe(200);
    // The webapp gave up after 8 seconds and retries 2 seconds later with the old cookie.
    await t.prisma.userRefreshToken.updateMany({
      where: { replacedAt: { not: null } },
      data: { replacedAt: new Date(Date.now() - 10_000) },
    });
    expect((await refresh(cookie)).statusCode).toBe(200);
  });

  it('ends sessions after 30 days without use', async () => {
    const { cookie } = await signedInCandidate();
    await t.prisma.userSession.updateMany({
      data: { lastUsedAt: new Date(Date.now() - 30 * 24 * 60 * 60_000 - 1000) },
    });
    expect((await refresh(cookie)).statusCode).toBe(401);
    const session = await t.prisma.userSession.findFirstOrThrow();
    expect(session.revokedReason).toBe('idle');
  });

  it('ends the session of a suspended account', async () => {
    const { userId, cookie } = await signedInCandidate();
    await t.prisma.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });
    expect((await refresh(cookie)).statusCode).toBe(401);
    const session = await t.prisma.userSession.findFirstOrThrow();
    expect(session.revokedReason).toBe('account-suspended');
  });

  it('never accepts the admin refresh cookie', async () => {
    const { cookie } = await signedInCandidate();
    const response = await t.app.inject({
      method: 'POST',
      url: REFRESH,
      headers: {
        origin: WEBAPP_ORIGIN,
        'x-request-id': 'e2e-admin-cookie',
        cookie: `studipod_admin_refresh=${cookie}`,
      },
    });
    expect(response.statusCode).toBe(401);
  });
});
