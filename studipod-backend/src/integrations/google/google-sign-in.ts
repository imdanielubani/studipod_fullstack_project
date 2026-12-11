import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { authConfig } from '../../config/auth.config';
import type { SignInVerification } from '../sign-in-identity';

/**
 * The redirect URI Google Identity Services uses for its pop-up code flow: the code comes
 * back to the page by postMessage, never through a redirect.
 */
export const GOOGLE_POPUP_REDIRECT_URI = 'postmessage';
/** Calls to Google (code exchange, signing keys) give up after this long. */
export const GOOGLE_TIMEOUT_MS = 10_000;
const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const MAX_NAME_LENGTH = 200;

type Settings = ConfigType<typeof authConfig>;

/** Both settings are needed: the client ID to check tokens, the secret to exchange codes. */
export function isGoogleConfigured(settings: Settings): boolean {
  return Boolean(settings.googleClientId && settings.googleClientSecret);
}

/**
 * Google sign-in without any third party in between. The webapp opens Google's pop-up
 * (Google Identity Services, authorization code flow) and sends the one-time code here.
 * The API exchanges it with Google using the client secret, then verifies the returned ID
 * token: Google's signature, issued for this client ID, Google as issuer, not expired.
 * Google only proves who the candidate is; the session stays with the StudiPod API.
 */
@Injectable()
export class GoogleSignInVerifier {
  private readonly logger = new Logger(GoogleSignInVerifier.name);
  private client: OAuth2Client | null = null;

  constructor(@Inject(authConfig.KEY) private readonly settings: Settings) {}

  isConfigured(): boolean {
    return isGoogleConfigured(this.settings);
  }

  async verify(code: string): Promise<SignInVerification> {
    const client = this.oauthClient();

    let idToken: string | null | undefined;
    try {
      const { tokens } = await client.getToken({
        code,
        redirect_uri: GOOGLE_POPUP_REDIRECT_URI,
      });
      idToken = tokens.id_token;
    } catch (error: unknown) {
      if (isBadCode(error)) {
        this.logger.warn(`Google refused the sign-in code: ${describe(error)}`);
        return { ok: false, reason: 'INVALID_CODE' };
      }
      // Wrong client ID or secret, rate limited, Google down or no answer: not the candidate's
      // fault, so it is reported as unavailable and logged as an error to be fixed.
      this.logger.error(`Google sign-in code exchange failed: ${describe(error)}`);
      return { ok: false, reason: 'UNREACHABLE' };
    }
    if (!idToken) return { ok: false, reason: 'INVALID_TOKEN' };

    let payload: TokenPayload | undefined;
    try {
      const ticket = await client.verifyIdToken({
        idToken,
        audience: this.settings.googleClientId,
      });
      payload = ticket.getPayload();
    } catch (error: unknown) {
      // Fetching Google's signing keys failed: Google could not be reached.
      if (isNetworkFailure(error)) {
        this.logger.error(`Google signing keys could not be fetched: ${describe(error)}`);
        return { ok: false, reason: 'UNREACHABLE' };
      }
      this.logger.warn(`Google ID token refused: ${describe(error)}`);
      return { ok: false, reason: 'INVALID_TOKEN' };
    }
    if (!payload?.sub || !GOOGLE_ISSUERS.has(payload.iss)) {
      return { ok: false, reason: 'INVALID_TOKEN' };
    }
    if (!payload.email) return { ok: false, reason: 'NO_EMAIL' };

    return {
      ok: true,
      identity: {
        provider: 'google',
        subject: payload.sub,
        email: payload.email,
        emailVerified: payload.email_verified === true,
        name: nameFrom(payload),
      },
    };
  }

  private oauthClient(): OAuth2Client {
    this.client ??= new OAuth2Client({
      clientId: this.settings.googleClientId,
      clientSecret: this.settings.googleClientSecret,
      redirectUri: GOOGLE_POPUP_REDIRECT_URI,
      transporterOptions: { timeout: GOOGLE_TIMEOUT_MS },
    });
    return this.client;
  }
}

/** The full name Google shares, else given + family name, else null. */
export function nameFrom(payload: TokenPayload): string | null {
  const full =
    payload.name?.trim() ||
    [payload.given_name, payload.family_name]
      .map((part) => part?.trim() ?? '')
      .filter(Boolean)
      .join(' ');
  return full ? full.slice(0, MAX_NAME_LENGTH) : null;
}

/** Google errors that mean the code itself is bad (used, expired, malformed or forged). */
const BAD_CODE_ERRORS = new Set(['invalid_grant', 'invalid_request']);

/**
 * Google answered 400 with invalid_grant / invalid_request: the code is wrong. Any other
 * answer (invalid_client, redirect_uri_mismatch, 429, 5xx) or none at all is not.
 */
function isBadCode(error: unknown): boolean {
  const body = responseError(error);
  return responseStatus(error) === 400 && body !== null && BAD_CODE_ERRORS.has(body);
}

/** No answer (timeout, DNS, connection) or a 5xx / 429 from Google. */
function isNetworkFailure(error: unknown): boolean {
  const status = responseStatus(error);
  if (status !== null) return status >= 500 || status === 429;
  return typeof error === 'object' && error !== null && 'code' in error;
}

function responseError(error: unknown): string | null {
  if (typeof error !== 'object' || error === null || !('response' in error)) return null;
  const body = (error as { response?: { data?: { error?: unknown } } }).response?.data?.error;
  return typeof body === 'string' ? body : null;
}

function responseStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null || !('response' in error)) return null;
  const { response } = error as { response?: { status?: unknown } };
  return typeof response?.status === 'number' ? response.status : null;
}

/** A short, secret-free description for logs (never the code or token). */
function describe(error: unknown): string {
  const status = responseStatus(error);
  const body = responseError(error);
  if (status !== null) return `HTTP ${status}${body ? ` ${body}` : ''}`;
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return String(error.code);
  }
  return error instanceof Error ? error.name : 'unknown error';
}
