import type { ConfigType } from '@nestjs/config';
import type { TokenPayload } from 'google-auth-library';
import type { authConfig } from '../../config/auth.config';
import {
  GOOGLE_POPUP_REDIRECT_URI,
  GOOGLE_TIMEOUT_MS,
  GoogleSignInVerifier,
  isGoogleConfigured,
  nameFrom,
} from './google-sign-in';

const getToken = jest.fn();
const verifyIdToken = jest.fn();
const constructed: unknown[] = [];

jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn().mockImplementation((options: unknown) => {
    constructed.push(options);
    return { getToken, verifyIdToken };
  }),
}));

type Settings = ConfigType<typeof authConfig>;

const SETTINGS: Settings = {
  adminEmailDomain: 'studipod.com',
  breachedPasswordCheckEnabled: false,
  googleClientId: 'client-123.apps.googleusercontent.com',
  googleClientSecret: 'test-only-secret',
  twoStepEncryptionKey: '',
};

const PAYLOAD: TokenPayload = {
  iss: 'https://accounts.google.com',
  sub: '110169484474386276334',
  aud: SETTINGS.googleClientId,
  iat: 1,
  exp: 2,
  email: 'amara.okafor@example.com',
  email_verified: true,
  name: 'Amara Ngozi Okafor',
};

function googleAnswers(payload: TokenPayload | undefined): void {
  getToken.mockResolvedValue({ tokens: { id_token: 'id-token' } });
  verifyIdToken.mockResolvedValue({ getPayload: () => payload });
}

/** An error shaped like gaxios's: Google answered with `status`. */
function httpError(status: number, error = 'invalid_grant'): Error {
  return Object.assign(new Error('request failed'), { response: { status, data: { error } } });
}

describe('isGoogleConfigured', () => {
  it('needs both the client ID and the client secret', () => {
    expect(isGoogleConfigured(SETTINGS)).toBe(true);
    expect(isGoogleConfigured({ ...SETTINGS, googleClientId: '' })).toBe(false);
    expect(isGoogleConfigured({ ...SETTINGS, googleClientSecret: '' })).toBe(false);
  });
});

describe('GoogleSignInVerifier', () => {
  let verifier: GoogleSignInVerifier;

  beforeEach(() => {
    getToken.mockReset();
    verifyIdToken.mockReset();
    constructed.length = 0;
    verifier = new GoogleSignInVerifier(SETTINGS);
  });

  it('exchanges the code for the pop-up flow and checks the token is for this client', async () => {
    googleAnswers(PAYLOAD);
    await expect(verifier.verify('code-1')).resolves.toEqual({
      ok: true,
      identity: {
        provider: 'google',
        subject: PAYLOAD.sub,
        email: PAYLOAD.email,
        emailVerified: true,
        name: 'Amara Ngozi Okafor',
      },
    });
    expect(getToken).toHaveBeenCalledWith({
      code: 'code-1',
      redirect_uri: GOOGLE_POPUP_REDIRECT_URI,
    });
    expect(verifyIdToken).toHaveBeenCalledWith({
      idToken: 'id-token',
      audience: SETTINGS.googleClientId,
    });
    expect(constructed).toEqual([
      {
        clientId: SETTINGS.googleClientId,
        clientSecret: SETTINGS.googleClientSecret,
        redirectUri: GOOGLE_POPUP_REDIRECT_URI,
        transporterOptions: { timeout: GOOGLE_TIMEOUT_MS },
      },
    ]);
  });

  it('reuses one Google client', async () => {
    googleAnswers(PAYLOAD);
    await verifier.verify('code-1');
    await verifier.verify('code-2');
    expect(constructed).toHaveLength(1);
  });

  it('reports a code Google refuses (invalid_grant) as INVALID_CODE', async () => {
    getToken.mockRejectedValue(httpError(400));
    await expect(verifier.verify('used')).resolves.toEqual({ ok: false, reason: 'INVALID_CODE' });
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  it('reports a server set-up problem or rate limiting as UNREACHABLE, not a bad code', async () => {
    for (const [status, body] of [
      [401, 'invalid_client'],
      [400, 'redirect_uri_mismatch'],
      [400, 'unauthorized_client'],
      [429, 'rate_limit_exceeded'],
    ] as const) {
      getToken.mockRejectedValueOnce(httpError(status, body));
      await expect(verifier.verify('c')).resolves.toEqual({ ok: false, reason: 'UNREACHABLE' });
    }
  });

  it("reports a failure to fetch Google's signing keys as UNREACHABLE", async () => {
    getToken.mockResolvedValue({ tokens: { id_token: 'id-token' } });
    verifyIdToken.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ECONNRESET' }));
    await expect(verifier.verify('c')).resolves.toEqual({ ok: false, reason: 'UNREACHABLE' });
    verifyIdToken.mockRejectedValueOnce(httpError(503, 'backend_error'));
    await expect(verifier.verify('c')).resolves.toEqual({ ok: false, reason: 'UNREACHABLE' });
  });

  it('reports no answer or a Google outage (5xx) as UNREACHABLE', async () => {
    getToken.mockRejectedValueOnce(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }));
    await expect(verifier.verify('c')).resolves.toEqual({ ok: false, reason: 'UNREACHABLE' });
    getToken.mockRejectedValueOnce(httpError(503, 'backend_error'));
    await expect(verifier.verify('c')).resolves.toEqual({ ok: false, reason: 'UNREACHABLE' });
  });

  it('refuses when Google returns no ID token', async () => {
    getToken.mockResolvedValue({ tokens: { access_token: 'a' } });
    await expect(verifier.verify('c')).resolves.toEqual({ ok: false, reason: 'INVALID_TOKEN' });
  });

  it('refuses an ID token that fails verification (signature, audience, expiry)', async () => {
    getToken.mockResolvedValue({ tokens: { id_token: 'id-token' } });
    verifyIdToken.mockRejectedValue(
      new Error('Wrong recipient, payload audience != requiredAudience'),
    );
    await expect(verifier.verify('c')).resolves.toEqual({ ok: false, reason: 'INVALID_TOKEN' });
  });

  it.each([
    ['no payload', undefined],
    ['another issuer', { ...PAYLOAD, iss: 'https://evil.example.com' }],
    ['no subject', { ...PAYLOAD, sub: '' }],
  ])('refuses %s', async (_, payload) => {
    googleAnswers(payload);
    await expect(verifier.verify('c')).resolves.toEqual({ ok: false, reason: 'INVALID_TOKEN' });
  });

  it('refuses a token without an email', async () => {
    googleAnswers({ ...PAYLOAD, email: undefined });
    await expect(verifier.verify('c')).resolves.toEqual({ ok: false, reason: 'NO_EMAIL' });
  });

  it('passes on an unverified email for the account rules to refuse', async () => {
    googleAnswers({ ...PAYLOAD, email_verified: false });
    await expect(verifier.verify('c')).resolves.toMatchObject({
      ok: true,
      identity: { emailVerified: false },
    });
  });
});

describe('nameFrom', () => {
  it('uses the full name, else given and family name, else nothing', () => {
    expect(nameFrom({ ...PAYLOAD, name: '  Amara Okafor ' })).toBe('Amara Okafor');
    expect(
      nameFrom({ ...PAYLOAD, name: undefined, given_name: 'Amara', family_name: 'Okafor' }),
    ).toBe('Amara Okafor');
    expect(nameFrom({ ...PAYLOAD, name: undefined, given_name: 'Amara' })).toBe('Amara');
    expect(nameFrom({ ...PAYLOAD, name: '' })).toBeNull();
  });
});
